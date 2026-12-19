#!/usr/bin/env python3
"""Generate the unsigned Siri Shortcuts that call the site's MCP server.

    python3 -I shortcuts/build.py <output-dir>
    shortcuts sign --mode anyone --input <dir>/X.shortcut --output public/shortcuts/X.shortcut

See shortcuts/README.md. Argument names come from the server's `tools/list`; rerun this and
re-sign whenever they change.
"""

import plistlib
import sys
import uuid
from pathlib import Path

ENDPOINT = "https://usa-club-rugby-eligibility.netlify.app/mcp/"  # keep the trailing slash
OBJ = "￼"

# The model Use Model asks. "ChatGPT" is the value a real export stores. Apple's own cloud model is
# stored as "Apple Intelligence" on OS 27 and "Private Cloud Compute" on 26 (from the cherri project's
# docs); it ran out of room for this prompt, so it isn't used.
MODEL = "ChatGPT"

# Tool results longer than this many lines are cut before the model sees them, and a question gets this
# many lookups.
MAX_LINES = 600
MAX_HOPS = 6

# `WFCondition` is a number. 100 and 8 match a real export; 99 is from memory of the format.
HAS_VALUE, BEGINS_WITH, CONTAINS, GREATER_THAN = 100, 8, 99, 2


def uid():
    return str(uuid.uuid4()).upper()


# --- values -----------------------------------------------------------------------------------


def out(action, name=None):
    """A reference to an action's output."""
    return {"Type": "ActionOutput", "OutputUUID": action["uuid"], "OutputName": name or action["name"]}


def var(name):
    return {"Type": "Variable", "VariableName": name}


def key(ref, *keys):
    """The same reference, reading dictionary keys from it."""
    return {
        **ref,
        "Aggrandizements": [{"Type": "WFDictionaryValueVariableAggrandizement", "DictionaryKey": k} for k in keys],
    }


def text(*parts):
    """A text token string; a dict part is a variable, a str part is literal."""
    s, att = "", {}
    for p in parts:
        if isinstance(p, dict):
            att["{%d, 1}" % len(s)] = p
            s += OBJ
        else:
            s += p
    return {"Value": {"string": s, "attachmentsByRange": att}, "WFSerializationType": "WFTextTokenString"}


def attach(ref):
    return {"Value": ref, "WFSerializationType": "WFTextTokenAttachment"}


def cond_input(ref):
    return {"Type": "Variable", "Variable": attach(ref)}


def dict_value(items):
    return {"Value": {"WFDictionaryFieldValueItems": items}, "WFSerializationType": "WFDictionaryFieldValue"}


def item(k, v, kind="text"):
    t = {"text": 0, "dict": 1, "number": 3, "bool": 4}[kind]
    if kind == "dict":
        value = dict_value(v)
    elif kind == "bool":
        value = {"Value": v, "WFSerializationType": "WFNumberSubstitutableState"}
    else:
        value = v if isinstance(v, dict) else text(str(v))
    return {"WFItemType": t, "WFKey": text(k), "WFValue": value}


# --- actions ----------------------------------------------------------------------------------


class Flow:
    def __init__(self):
        self.actions = []

    def add(self, ident, params=None, name=None, output=True):
        a = {"uuid": uid(), "name": name or ident.rsplit(".", 1)[-1]}
        p = dict(params or {})
        if output:
            p["UUID"] = a["uuid"]
            if name:
                p["CustomOutputName"] = name
        self.actions.append({"WFWorkflowActionIdentifier": ident, "WFWorkflowActionParameters": p})
        return a

    def ask(self, prompt, default=""):
        return self.add(
            "is.workflow.actions.ask",
            {"WFAskActionPrompt": prompt, "WFInputType": "Text", "WFAskActionDefaultAnswer": default},
            name="Provided Input",
        )

    def post(self, tool, args, name):
        """Get Contents of URL: one stateless JSON-RPC tools/call."""
        body = [
            item("jsonrpc", "2.0"),
            item("id", "1", "number"),
            item("method", "tools/call"),
            item("params", [item("name", tool), item("arguments", args, "dict")], "dict"),
        ]
        headers = [
            item("Content-Type", "application/json"),
            item("Accept", "application/json, text/event-stream"),
        ]
        return self.add(
            "is.workflow.actions.downloadurl",
            {
                "WFURL": ENDPOINT,
                "WFHTTPMethod": "POST",
                "WFHTTPBodyType": "JSON",
                "WFJSONValues": dict_value(body),
                "WFHTTPHeaders": dict_value(headers),
                "ShowHeaders": True,
            },
            name=name,
        )

    def get(self, source, k, name=None):
        return self.add(
            "is.workflow.actions.getvalueforkey",
            {"WFDictionaryKey": k, "WFInput": attach(source)},
            name=name or "Value for " + k,
        )

    def first(self, source, name=None):
        return self.add(
            "is.workflow.actions.getitemfromlist",
            {"WFItemSpecifier": "First Item", "WFInput": attach(source)},
            name=name or "First Item",
        )

    def parse(self, source, name):
        return self.add("is.workflow.actions.detect.dictionary", {"WFInput": attach(source)}, name=name)

    def tool_text(self, response, name):
        """result -> content -> first item -> text, as the server returns it (a JSON string)."""
        result = self.get(response, "result")
        content = self.get(out(result), "content")
        first = self.first(out(content))
        return result, self.get(out(first), "text", name=name)

    def if_(self, ref, condition, string=None, number=None):
        gid = uid()
        p = {"GroupingIdentifier": gid, "WFControlFlowMode": 0, "WFCondition": condition, "WFInput": cond_input(ref)}
        if string is not None:
            p["WFConditionalActionString"] = string
        if number is not None:
            p["WFNumberValue"] = str(number)
        self.add("is.workflow.actions.conditional", p, output=False)
        return gid

    def else_(self, gid):
        self.add(
            "is.workflow.actions.conditional",
            {"GroupingIdentifier": gid, "WFControlFlowMode": 1},
            output=False,
        )

    def end_if(self, gid):
        self.add(
            "is.workflow.actions.conditional",
            {"GroupingIdentifier": gid, "WFControlFlowMode": 2},
            name="If Result",
        )

    def repeat(self, source):
        gid = uid()
        self.add(
            "is.workflow.actions.repeat.each",
            {"GroupingIdentifier": gid, "WFControlFlowMode": 0, "WFInput": attach(source)},
            output=False,
        )
        return gid

    def end_repeat(self, gid):
        return self.add(
            "is.workflow.actions.repeat.each",
            {"GroupingIdentifier": gid, "WFControlFlowMode": 2},
            name="Repeat Results",
        )

    def text(self, *parts, name="Text"):
        return self.add("is.workflow.actions.gettext", {"WFTextActionText": text(*parts)}, name=name)

    def lines(self, source, name="Lines"):
        return self.add(
            "is.workflow.actions.text.combine",
            {"text": attach(source), "WFTextSeparator": "New Lines"},
            name=name,
        )

    def alert(self, title, *message):
        self.add(
            "is.workflow.actions.alert",
            {"WFAlertActionTitle": title, "WFAlertActionMessage": text(*message), "WFAlertActionCancelButtonShown": False},
            output=False,
        )

    def say(self, source):
        """Show the text, and speak it."""
        self.add("is.workflow.actions.showresult", {"Text": text(source)}, output=False)
        self.add(
            "is.workflow.actions.speaktext",
            {"WFText": text(source), "WFSpeakTextWait": True},
            output=False,
        )

    def guarded_call(self, tool, args, label, on_ok):
        """Make the call, and run on_ok(flow, parsed dictionary) only for a real answer.

        Three outcomes: the server is unreachable or rate limited (429 or an outage returns no
        JSON-RPC `result`), the tool reports an error (HTTP 200, `isError`, plain-text message
        instead of JSON), or the answer.
        """
        response = self.post(tool, args, name=label + " response")
        result = self.get(out(response), "result")
        ok = self.if_(out(result), HAS_VALUE)
        _, txt = self.tool_text(response, name=label + " text")
        json_ok = self.if_(out(txt), BEGINS_WITH, "{")
        parsed = self.parse(out(txt), name=label)
        on_ok(self, parsed)
        self.else_(json_ok)
        self.alert("Not found", out(txt))
        self.end_if(json_ok)
        self.else_(ok)
        self.alert(
            "Try again in a minute",
            "The eligibility server is busy or can't be reached right now (it allows 300 requests a minute).",
        )
        self.end_if(ok)

    def set_var(self, name, source):
        self.add("is.workflow.actions.setvariable", {"WFVariableName": name, "WFInput": attach(source)}, output=False)

    def append_var(self, name, source):
        self.add("is.workflow.actions.appendvariable", {"WFVariableName": name, "WFInput": attach(source)}, output=False)

    def post_text(self, body, name):
        """Get Contents of URL with a Text action's output as the body."""
        headers = [item("Content-Type", "application/json"), item("Accept", "application/json, text/event-stream")]
        return self.add(
            "is.workflow.actions.downloadurl",
            {
                "WFURL": ENDPOINT,
                "WFHTTPMethod": "POST",
                "WFHTTPBodyType": "File",
                "WFRequestVariable": attach(out(body)),
                "WFHTTPHeaders": dict_value(headers),
                "ShowHeaders": True,
            },
            name=name,
        )

    def repeat_count(self, n):
        gid = uid()
        self.add(
            "is.workflow.actions.repeat.count",
            {"GroupingIdentifier": gid, "WFControlFlowMode": 0, "WFRepeatCount": n},
            output=False,
        )
        return gid

    def end_repeat_count(self, gid):
        self.add("is.workflow.actions.repeat.count", {"GroupingIdentifier": gid, "WFControlFlowMode": 2}, output=False)

    def match(self, pattern, source, name):
        return self.add(
            "is.workflow.actions.text.match",
            {"WFMatchTextPattern": pattern, "text": text(source)},
            name=name,
        )

    def exit_(self):
        self.add("is.workflow.actions.exit", {}, output=False)

    def speak(self, *parts):
        self.add("is.workflow.actions.speaktext", {"WFText": text(*parts), "WFSpeakTextWait": True}, output=False)

    def ask_model(self, prompt, name):
        return self.add(
            "is.workflow.actions.askllm",
            {"WFLLMModel": MODEL, "WFGenerativeResultType": "Text", "FollowUp": False, "WFLLMPrompt": prompt},
            name=name,
        )

    def plist(self, glyph, color):
        return {
            "WFWorkflowActions": self.actions,
            "WFWorkflowClientVersion": "2900",
            "WFWorkflowMinimumClientVersion": 900,
            "WFWorkflowMinimumClientVersionString": "900",
            "WFWorkflowIcon": {"WFWorkflowIconStartColor": color, "WFWorkflowIconGlyphNumber": glyph},
            "WFWorkflowImportQuestions": [],
            "WFWorkflowInputContentItemClasses": ["WFStringContentItem"],
            "WFWorkflowTypes": ["WFWorkflowTypeShowInSearch"],
            "WFWorkflowHasShortcutInputVariables": False,
        }


# --- the assistant ----------------------------------------------------------------------------

INSTRUCTIONS = (
    "You are a voice assistant for USA Club Rugby player eligibility. You can call tools on an MCP server. "
    "Reply with ONLY one JSON object, no code fences and no other text. To call a tool, reply "
    '{"tool": "<name>", "arguments": {...}} using the argument names in the schemas. To answer, reply '
    '{"say": "<short spoken answer, under 40 words, no markdown>"}. '
    "Find a club key with list_clubs and a competition id with list_seasons (competitions: true) before "
    "using them. Filter results (side, status, team, leaders) to keep them short. "
    "If a tool result is empty, say the server is busy and to try again in a minute. Never invent data. "
    "Tool results are cut after about 600 lines, so filter when you can. "
    "For a club's top scorer: get_club_eligibility lists the club's competitions by name; list_seasons "
    "(competitions: true) gives their ids; call get_competition for each with leaders: 50 and pick the club's players. "
    "Tools: "
)
STOP = r"(?i)^\W*(stop|cancel|exit|quit|goodbye|never mind)\b"
BODY_LIST = '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'


def assistant():
    f = Flow()
    listing = f.text(BODY_LIST, name="Tools request")
    response = f.post_text(listing, name="Tools response")
    result = f.get(out(response), "result")
    tools = f.get(out(result), "tools", name="Tools")
    ready = f.if_(out(tools), HAS_VALUE)
    each_tool = f.repeat(out(tools))
    f.text(
        "- ", key(var("Repeat Item"), "name"), ": ", key(var("Repeat Item"), "description"),
        " Arguments: ", key(var("Repeat Item"), "inputSchema", "properties"),
        " Required: ", key(var("Repeat Item"), "inputSchema", "required"), name="Tool summary",
    )
    summaries = f.end_repeat(each_tool)
    compact = f.lines(out(summaries), name="Tool list")
    f.set_var("Tools", out(compact))
    system = f.text(INSTRUCTIONS, var("Tools"), name="Instructions")
    f.set_var("System", out(system))
    history = f.text("", name="Empty history")
    f.set_var("History", out(history))

    f.speak("What would you like to know?")
    turns = f.repeat_count(1)  # one question, then done
    heard = f.add("is.workflow.actions.dictatetext", {}, name="Dictated Text")
    f.set_var("Heard", out(heard))
    stop = f.match(STOP, var("Heard"), "Stop words")
    stopping = f.if_(out(stop), HAS_VALUE)
    f.speak("Okay, goodbye.")
    f.exit_()
    f.end_if(stopping)
    f.add(
        "is.workflow.actions.notification",
        {"WFNotificationActionTitle": "Club Rugby", "WFNotificationActionBody": text("Looking up: ", var("Heard"))},
        output=False,
    )
    said = f.text("User: ", var("Heard"), name="User line")
    f.append_var("History", out(said))
    go = f.text("go", name="Go")
    f.set_var("Hops", out(go))

    def finish(answer):
        """Show the answer on screen and speak it, and stop looking things up."""
        f.set_var("Answer", answer)
        f.say(var("Answer"))
        line = f.text("Assistant: ", var("Answer"), name="Assistant line")
        f.append_var("History", out(line))
        done = f.text("done", name="Done")
        f.set_var("Hops", out(done))

    hops = f.repeat_count(MAX_HOPS)
    live = f.if_(var("Hops"), 4, "go")
    prompt = text(var("System"), "\n\nConversation so far:\n", var("History"), "\n\nYour JSON reply:")
    reply = f.ask_model(prompt, "Model reply")
    parsed = f.parse(out(reply), "Reply")
    tool = f.get(out(parsed), "tool", name="Tool name")
    calling = f.if_(out(tool), HAS_VALUE)
    body = f.text(
        '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"', out(tool),
        '","arguments":', key(out(parsed), "arguments"), "}}", name="Tool request",
    )
    call = f.post_text(body, name="Tool response")
    call_result = f.get(out(call), "result")
    content = f.get(out(call_result), "content")
    first = f.first(out(content))
    answer = f.get(out(first), "text", name="Tool text")
    rows = f.add(
        "is.workflow.actions.text.split",
        {"text": attach(out(answer)), "WFTextSeparator": "New Lines"},
        name="Result lines",
    )
    count = f.add("is.workflow.actions.count", {"WFCountType": "Items", "Input": attach(out(rows))}, name="Line count")
    long = f.if_(out(count), GREATER_THAN, number=MAX_LINES)
    head = f.add(
        "is.workflow.actions.getitemfromlist",
        {"WFItemSpecifier": "Items in Range", "WFItemRangeStart": 1, "WFItemRangeEnd": MAX_LINES, "WFInput": attach(out(rows))},
        name="First lines",
    )
    f.set_var("Trimmed", out(f.lines(out(head), name="Cut result")))
    f.else_(long)
    f.set_var("Trimmed", out(f.lines(out(rows), name="Whole result")))
    f.end_if(long)
    returned = f.text("Tool ", out(tool), " returned: ", var("Trimmed"), name="Tool line")
    f.append_var("History", out(returned))
    f.else_(calling)
    say = f.get(out(parsed), "say", name="Say")
    has_say = f.if_(out(say), HAS_VALUE)
    finish(out(say))
    f.else_(has_say)
    finish(out(reply))  # JSON, but neither a tool call nor a "say": show what the model wrote
    f.end_if(has_say)
    f.end_if(calling)
    f.end_if(live)
    f.end_repeat_count(hops)

    stuck = f.if_(var("Hops"), 4, "go")
    f.set_var("Answer", out(f.text("I couldn't finish that. Here is what I found:\n", var("History"), name="Gave up")))
    f.say(var("Answer"))
    f.end_if(stuck)
    f.end_repeat_count(turns)
    f.else_(ready)
    f.alert("Try again in a minute", "The eligibility server is busy or can't be reached right now.")
    f.end_if(ready)
    return f.plist(59769, 4282601983)


SHORTCUTS = {"Club Rugby": assistant}


if __name__ == "__main__":
    dest = Path(sys.argv[1])
    dest.mkdir(parents=True, exist_ok=True)
    for title, build in SHORTCUTS.items():
        path = dest / f"{title}.shortcut"
        with path.open("wb") as fh:
            plistlib.dump(build(), fh, fmt=plistlib.FMT_BINARY)
        print(path)
