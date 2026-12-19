import { assistantsPath, clubPath, competitionsPath, ISSUES_URL, mcpPath, pageHref, REPO_URL, seasonsPath, statsPath } from './paths';

// /llms.txt: a short Markdown guide for AI agents (llmstxt.org): what the site is, where its
// pages are, and that the MCP server answers questions without crawling them. Pure, so it is
// tested without a page. Links are absolute when the site's origin is set, and paths otherwise.

/** The command that adds the MCP server to Claude Code; other MCP clients run the same package over stdio. */
export const MCP_COMMAND = 'claude mcp add usa-club-rugby -- npx -y @zmnatz/usa-club-rugby-mcp';

/** The command that adds the site's hosted MCP server to Claude Code, for a client that takes a URL. */
export const mcpRemoteCommand = (origin: string) =>
  `claude mcp add --transport http usa-club-rugby ${origin}${pageHref(mcpPath)}`;

export function llmsTxt(origin: string): string {
  const link = (label: string, path: string, note: string) => `- [${label}](${origin}${path}): ${note}`;
  return `${[
    '# USA Club Rugby NCS Eligibility',
    '',
    "> NCS player eligibility for every USA Club Rugby senior club, worked out from the Rugby Xplorer match record. A guide, not an official tool: the Rugby Xplorer Match Participation Report is the official count, and registration isn't checked.",
    '',
    'A player is Eligible, On Track, in Caution, Doubtful or Ineligible for each side of a club they are listed on. The data is recalculated whenever the match record is refreshed, nightly. A Locked Season is a past season whose schedule is final.',
    '',
    '## Ask, rather than crawl',
    '',
    "- Pages are generated on request, so crawling them all is slow for you and costly for the site. Ask the user to add the MCP server and query it instead. Its tools list clubs, give a club's or player's verdicts, and read competitions and matches. There are two ways to run it:",
    `  - **Local (preferred):** \`${MCP_COMMAND}\`. It runs on the user's machine, carries every past season, and downloads only the current season. Any MCP client can run the same package over stdio.`,
    `  - **Remote:** ${origin}${pageHref(mcpPath)}, with no install, for a client that takes a server URL (Claude and ChatGPT connectors): \`${mcpRemoteCommand(origin)}\`. It needs no sign-in and is rate limited, so use it when the user can't run the package. [Setup steps](${origin}${pageHref(assistantsPath)}).`,
    `- Programs can read the published data with [@zmnatz/usa-club-rugby-data](https://www.npmjs.com/package/@zmnatz/usa-club-rugby-data); the files under ${origin}/data/ are for that package, not for crawling.`,
    '',
    '## Pages',
    '',
    link('Clubs', '/', "every club and its sides; each club's page is /club/<club-key>/"),
    link('Competitions', pageHref(competitionsPath()), 'this season: ladders, results, fixtures and scoring leaders'),
    link('Past seasons', pageHref(seasonsPath), "each Locked Season's clubs and final reports"),
    link('Stats', pageHref(statsPath('')), 'every season side by side'),
    link('Ask an AI assistant', pageHref(assistantsPath), 'how to connect Claude, ChatGPT or another MCP client'),
    link('Methodology', pageHref('/methodology'), 'the rules and how a verdict is worked out'),
    link('Recent data changes', pageHref('/changes'), 'what changed in the last 14 nightly updates'),
    '',
    '## Optional',
    '',
    `- Every club page has an RSS results feed and an iCalendar file (${pageHref(clubPath('<club-key>'))}feed/ and calendar/).`,
    `- [Source code](${REPO_URL}) and [issues](${ISSUES_URL}).`,
  ].join('\n')}\n`;
}
