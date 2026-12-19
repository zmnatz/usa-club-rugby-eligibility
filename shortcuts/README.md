# Siri Shortcuts

`build.py` generates the three shortcuts that call the MCP server at `/mcp/`; the signed files are in `public/shortcuts/` and linked from `/assistants/`. Commit only signed files.

```sh
python3 -I shortcuts/build.py /tmp/shortcuts-unsigned
for p in "Club Eligibility:club-eligibility" "Player Lookup:player-lookup" "Scoring Leaders:scoring-leaders"; do
  shortcuts sign --mode anyone --input "/tmp/shortcuts-unsigned/${p%%:*}.shortcut" --output "public/shortcuts/${p##*:}.shortcut"
done
```

Signing needs macOS, and `--mode anyone` sends a copy to Apple. Rerun both steps when a tool's `inputSchema` (from `tools/list`) changes, and say so in the changelog.
