# @zmnatz/usa-club-rugby-mcp

An [MCP](https://modelcontextprotocol.io) server for USA Club Rugby NCS eligibility, so an AI agent can ask about clubs, players, verdicts, competitions and matches without knowing the file layout. It answers from the data [`@zmnatz/usa-club-rugby-data`](../usa-club-rugby-data/README.md) publishes nightly. Every tool is read-only.

> A guide, not an official tool. The Rugby Xplorer Match Participation Report is the official count, and registration isn't checked.

```sh
claude mcp add usa-club-rugby -- npx -y @zmnatz/usa-club-rugby-mcp
```

Node 20 or later. Other MCP clients run the same command over stdio.

## Hosted

The site serves the same tools over MCP's Streamable HTTP, so a client that takes a URL needs no install:

```sh
claude mcp add --transport http usa-club-rugby https://usa-club-rugby-eligibility.netlify.app/mcp/
```

It is stateless (every request stands alone, replies are plain JSON, no session) and answers from the deploy's own nightly data. `handleMcpRequest(request, client)` is the same handler as a function from a web `Request` to a `Response`.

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

The package carries every Locked Season's files (about 5 MB, the bulk of the install), because a Locked Season never changes. A season locked after the release is read from the site. The current season, competitions and matches are read from the deployed site as each tool needs them.

Files read from the site are kept in `~/.cache/usa-club-rugby-mcp` (`$XDG_CACHE_HOME` if set), with their ETags. The data changes once a night, so a later session makes one small request to find out whether the night's data has changed, and downloads a file again only if it has. If the site can't be reached, it uses the copy from an earlier session and says so on stderr.

| Option | |
|---|---|
| `--url <url>` | read the current season from another deployment's data directory |
| `--local <dir>` | read everything from a directory, e.g. a checkout's `public/data` (no network) |
| `--no-bundled` | read the Locked Seasons from the site too |
| `--cache-dir <dir>` | keep downloaded files here |
| `--no-cache` | download every file each session |

Every request it makes to the site sends the user agent `usa-club-rugby-mcp/<version>`, and nothing else about you or your machine, so the site's operator can tell this traffic from other traffic.

To use it in your own program, `createMcpServer(client)` returns an MCP server over a `createPublishedClient(...)`, `bundledReader(dir, fallback)` is the reader that prefers the bundled files, and `cachedReader({ dir, baseUrl })` is the one that keeps downloads on disk.
