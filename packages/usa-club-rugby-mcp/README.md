# @zmnatz/usa-club-rugby-mcp

An [MCP](https://modelcontextprotocol.io) server for USA Club Rugby NCS eligibility, so an AI agent can ask about clubs, players, verdicts, competitions and matches without knowing the file layout. It answers from the data [`@zmnatz/usa-club-rugby-data`](../usa-club-rugby-data/README.md) publishes nightly. Every tool is read-only.

> A guide, not an official tool. The Rugby Xplorer Match Participation Report is the official count, and registration isn't checked.

```sh
claude mcp add usa-club-rugby -- npx -y @zmnatz/usa-club-rugby-mcp
```

Node 20 or later. Other MCP clients run the same command over stdio.

## Tools

| Tool | Answers |
|---|---|
| `list_clubs` | the current season's clubs and their sides, with when the data was calculated |
| `get_club_eligibility` | a club's verdicts side by side; filter by side or status |
| `search_players` | players by name, with their CMS ids and clubs |
| `get_player` | one player's verdicts, and with `seasons: true` their past seasons |
| `list_seasons` | the Locked Seasons, and optionally every season's competitions |
| `get_competition` | a competition's ladder, filtered fixtures and scoring leaders |
| `get_match` | a played match's team sheets and events |

## What it downloads

The package carries every Locked Season's files (about 5 MB, the bulk of the install), because a Locked Season never changes. A season locked after the release is read from the site. The current season, competitions and matches are read from the deployed site as each tool needs them, each file once per session.

| Option | |
|---|---|
| `--url <url>` | read the current season from another deployment's data directory |
| `--local <dir>` | read everything from a directory, e.g. a checkout's `public/data` (no network) |
| `--no-bundled` | read the Locked Seasons from the site too |

To use it in your own program, `createMcpServer(client)` returns an MCP server over a `createPublishedClient(...)`, and `bundledReader(dir, fallback)` is the reader that prefers the bundled files.
