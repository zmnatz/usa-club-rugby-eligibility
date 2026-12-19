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

# `WFCondition` is a number. 100 and 8 match a real export; 99 is from memory of the format.
HAS_VALUE, BEGINS_WITH, CONTAINS = 100, 8, 99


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

    def if_(self, ref, condition, string=None):
        gid = uid()
        p = {"GroupingIdentifier": gid, "WFControlFlowMode": 0, "WFCondition": condition, "WFInput": cond_input(ref)}
        if string is not None:
            p["WFConditionalActionString"] = string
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


# --- the three shortcuts ----------------------------------------------------------------------


def club_eligibility():
    f = Flow()
    club = f.ask("Which club? (part of the name, e.g. Rocky Gorge)")

    def got_clubs(f, parsed):
        clubs = f.get(out(parsed), "clubs")
        first = f.first(out(clubs), name="Matching club")
        has = f.if_(out(first), HAS_VALUE)
        key_ = f.get(out(first), "key", name="Club key")

        def got_club(f, verdicts):
            sides = f.get(out(verdicts), "sides")
            each = f.repeat(out(sides))
            f.text(
                key(var("Repeat Item"), "label"), ": ", key(var("Repeat Item"), "summary", "eligible"),
                " of ", key(var("Repeat Item"), "summary", "total"), " eligible", name="Side line",
            )
            results = f.end_repeat(each)
            lines = f.lines(out(results))
            summary = f.text(key(out(first), "name"), ".\n", out(lines), name="Summary")
            f.say(out(summary))

        f.guarded_call("get_club_eligibility", [item("club", text(out(key_)))], "Eligibility", got_club)
        f.else_(has)
        f.alert("No club found", "No club's name contains ", out(club), ".")
        f.end_if(has)

    f.guarded_call("list_clubs", [item("search", text(out(club)))], "Clubs", got_clubs)
    return f.plist(59511, 4282601983)


def player_lookup():
    f = Flow()
    name = f.ask("Player name (at least 2 letters)")

    def got_players(f, parsed):
        players = f.get(out(parsed), "players")
        top = f.add(
            "is.workflow.actions.getitemfromlist",
            {"WFItemSpecifier": "Items in Range", "WFItemRangeStart": 1, "WFItemRangeEnd": 5, "WFInput": attach(out(players))},
            name="First five",
        )
        each = f.repeat(out(top))
        f.text(key(var("Repeat Item"), "name"), ", ", key(var("Repeat Item"), "clubs"), name="Player line")
        results = f.end_repeat(each)
        lines = f.lines(out(results))
        summary = f.text(out(lines), name="Summary")
        has = f.if_(out(lines), HAS_VALUE)
        f.say(out(summary))
        f.else_(has)
        f.alert("No players found", "No current player's name contains ", out(name), ".")
        f.end_if(has)

    f.guarded_call("search_players", [item("name", text(out(name)))], "Players", got_players)
    return f.plist(59769, 4292093695)


def scoring_leaders():
    f = Flow()
    comp = f.ask("Which competition? (part of the name, e.g. Capital Men D1)")

    def got_seasons(f, parsed):
        seasons = f.get(out(parsed), "competitions", name="Seasons")
        current = f.first(out(seasons), name="Current season")
        comps = f.get(out(current), "competitions", name="Competitions")
        each = f.repeat(out(comps))
        hit = f.if_(key(var("Repeat Item"), "name"), CONTAINS, text(out(comp)))
        f.add(
            "is.workflow.actions.appendvariable",
            {"WFVariableName": "Matches", "WFInput": attach(var("Repeat Item"))},
            output=False,
        )
        f.end_if(hit)
        f.end_repeat(each)
        found = f.add("is.workflow.actions.getvariable", {"WFVariable": attach(var("Matches"))}, name="Matches")
        match = f.first(out(found), name="Competition")
        has = f.if_(out(match), HAS_VALUE)
        comp_id = f.get(out(match), "id", name="Competition id")

        def got_comp(f, details):
            players = f.get(out(details), "leaders", name="Leaders")
            players = f.get(out(players), "players", name="Top scorers")
            each = f.repeat(out(players))
            f.text(
                key(var("Repeat Item"), "name"), " of ", key(var("Repeat Item"), "team"), ", ",
                key(var("Repeat Item"), "points"), " points", name="Scorer line",
            )
            results = f.end_repeat(each)
            lines = f.lines(out(results))
            summary = f.text("Top scorers in ", key(out(match), "name"), ".\n", out(lines), name="Summary")
            f.say(out(summary))

        f.guarded_call(
            "get_competition",
            [item("id", text(out(comp_id))), item("leaders", "5", "number"), item("played", True, "bool")],
            "Competition",
            got_comp,
        )
        f.else_(has)
        f.alert("No competition found", "No competition this season has a name containing ", out(comp), ".")
        f.end_if(has)

    f.guarded_call("list_seasons", [item("competitions", True, "bool")], "Seasons", got_seasons)
    return f.plist(59664, 4292093695)


SHORTCUTS = {
    "Club Eligibility": club_eligibility,
    "Player Lookup": player_lookup,
    "Scoring Leaders": scoring_leaders,
}


if __name__ == "__main__":
    dest = Path(sys.argv[1])
    dest.mkdir(parents=True, exist_ok=True)
    for title, build in SHORTCUTS.items():
        path = dest / f"{title}.shortcut"
        with path.open("wb") as fh:
            plistlib.dump(build(), fh, fmt=plistlib.FMT_BINARY)
        print(path)
