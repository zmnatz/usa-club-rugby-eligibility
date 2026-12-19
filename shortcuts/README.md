# Siri Shortcut

`build.py` generates the "Rugby Eligibility" shortcut, a voice assistant that talks to the MCP server at `/mcp/`; the signed file is `public/shortcuts/rugby-eligibility.shortcut`, linked from `/assistants/`. Commit only the signed file.

```sh
python3 -I shortcuts/build.py /tmp/shortcuts-unsigned
shortcuts sign --mode anyone --input "/tmp/shortcuts-unsigned/Rugby Eligibility.shortcut" --output public/shortcuts/rugby-eligibility.shortcut
```

Signing needs macOS, and `--mode anyone` sends a copy to Apple.

## How it works

It posts `tools/list`, then speaks a prompt and takes one question: dictate it, ask Apple's private cloud model (the Use Model action, so it needs Apple Intelligence; `MODEL` in `build.py` is `Apple Intelligence` on OS 27 and `Private Cloud Compute` on 26) to reply with JSON, either `{"tool", "arguments"}` or `{"say"}`, call the tool and feed the result back (up to 5 hops), speak the answer. Saying "stop", "cancel", "exit", "quit", "goodbye" or "never mind" instead of a question ends it. Siri only matches the shortcut's name, so the question can't be in the same sentence. Its `{"jsonrpc":...}` requests are Text actions posted as a file.

## When the MCP server changes

Tools, arguments and fields can change freely: the shortcut reads the schemas from `tools/list` each run. Check it when any of these change, since it hardcodes them:

- The URL, with its trailing slash, and the `Accept: application/json, text/event-stream` header.
- The envelope: `result.tools` for the list, `result.content[0].text` for a tool's answer.
- How errors come back (HTTP 200 with `isError` and plain text, or no `result` on a 429).
