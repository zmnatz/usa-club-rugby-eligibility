# Publishing the calculated data to a GitHub branch

This project doesn't publish `public/data` to an orphan `data` branch (or any second host) for the MCP server to read. The MCP server reads the site's published data, cached on the user's disk.

## Why this is out of scope

- The issue's own gate was never met: "only worth doing if the MCP server's traffic turns out to matter — check the Netlify bandwidth report first." Netlify numbers were examined for the site's page generation (which ADR 024, #192, then fixed), but the MCP server's own traffic never showed up as a cost worth paying for a second hosting path.
- The recurring cost is already small: the MCP server keeps each file on disk with its ETag (#187, PR #191), so it downloads the current season's files once and revalidates for a few hundred bytes per session. A GitHub branch would save that one cold download.
- The cost of the branch itself: a second publishing path the nightly workflow must keep correct, raw.githubusercontent.com rate limits or jsDelivr's hours-long lag, and a public mirror of calculated data whose freshness could disagree with the site's — a second thing to verify against.

If the MCP server's traffic ever shows up in the Netlify report as significant, this is the design to pick up again: the nightly job force-pushes the current season's files (everything except `seasons/`) to an orphan `data` branch after a successful `bun run data`, and the MCP server defaults to it.

## Prior requests

- #188: "Publish the current season's data to a GitHub branch so the MCP server doesn't use Netlify bandwidth"
