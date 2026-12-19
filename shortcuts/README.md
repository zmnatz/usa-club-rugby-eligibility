# Siri Shortcuts

`build.py` generates the three shortcuts that call the MCP server at `/mcp/`; the signed files are in `public/shortcuts/` and linked from `/assistants/`. Commit only signed files.

```sh
python3 -I shortcuts/build.py /tmp/shortcuts-unsigned
for p in "Club Eligibility:club-eligibility" "Player Lookup:player-lookup" "Scoring Leaders:scoring-leaders"; do
  shortcuts sign --mode anyone --input "/tmp/shortcuts-unsigned/${p%%:*}.shortcut" --output "public/shortcuts/${p##*:}.shortcut"
done
```

Signing needs macOS, and `--mode anyone` sends a copy to Apple. Rerun both steps when a tool's `inputSchema` (from `tools/list`) changes, and say so in the changelog.

## When the MCP server changes

The shortcuts hardcode these, so check them whenever `packages/usa-club-rugby-mcp/src/server.ts` or a data shape it returns changes (adding tools, optional arguments or extra fields is safe):

- Tools and arguments: `list_clubs` (`search`), `get_club_eligibility` (`club`), `search_players` (`name`), `list_seasons` (`competitions`), `get_competition` (`id`, `leaders`, `played`), and any new required argument.
- Fields read from `result.content[0].text`: `clubs[].key` and `name`; `sides[].label`, `summary.eligible` and `summary.total`; `players[].name` and `clubs`; `competitions[0].competitions[].id` and `name`; `leaders.players[].name`, `team` and `points`.
- The URL, with its trailing slash, and the `Accept` header.

A renamed field doesn't fail: the shortcut speaks blanks. Rerun the three calls after a change.
