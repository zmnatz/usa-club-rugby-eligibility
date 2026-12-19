import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { verdictStatus } from './eligibility.ts';
import type { EligibilityBreakdown, PlayerEligibility } from './types.ts';
import { createPublishedClient, type PublishedClient } from './published.ts';

// An MCP server over the published data, so an agent can ask about clubs, players,
// competitions and matches without learning the file layout. Every tool is read-only
// and answers from the nightly published files through a `PublishedClient`.

const MAX_ROWS = 200;

const json = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 1) }] });
const failure = (message: string) => ({ isError: true, content: [{ type: 'text' as const, text: message }] });

/** A verdict without the raw rows, which only the detail views need. */
function verdict(player: PlayerEligibility) {
  return {
    playerId: player.playerId,
    name: player.name,
    team: player.teamName,
    status: verdictStatus(player),
    eligible: player.eligible,
    participation: player.participation,
    otherSides: player.otherSides.map(({ label, participation }) => ({ side: label, participation })),
    reasons: player.reasons,
    doubts: player.doubts ?? [],
    pending: player.pending,
    cautions: player.cautions,
  };
}

export function createMcpServer(client: PublishedClient = createPublishedClient()): McpServer {
  const server = new McpServer({ name: 'usa-club-rugby-data', version: '0.0.0' });
  const readOnly = { readOnlyHint: true, openWorldHint: true } as const;

  server.registerTool(
    'list_clubs',
    {
      description:
        'The current season clubs and their sides (teams). Use a club "key" from here with the other tools. Includes when the data was calculated.',
      inputSchema: { search: z.string().optional().describe('Only clubs whose name or key contains this text') },
      annotations: readOnly,
    },
    async ({ search }) => {
      const { clubs, season, generatedAt } = await client.index();
      const text = search?.toLowerCase();
      const found = clubs.filter(
        (club) => !text || club.name.toLowerCase().includes(text) || club.key.includes(text),
      );
      return json({
        season,
        generatedAt,
        clubs: found.map((club) => ({ key: club.key, name: club.name, sides: club.sides.map((side) => side.label) })),
      });
    },
  );

  server.registerTool(
    'get_club_eligibility',
    {
      description:
        "A club's current-season eligibility verdicts, side by side: each side's summary and its players' statuses (ineligible, doubtful, caution, on-track, eligible) with reasons. Filter to one side or status to keep it short.",
      inputSchema: {
        club: z.string().describe('Club key from list_clubs'),
        side: z.string().optional().describe('Side label such as "D1"'),
        status: z.enum(['ineligible', 'doubtful', 'caution', 'on-track', 'eligible']).optional(),
      },
      annotations: readOnly,
    },
    async ({ club, side, status }) => {
      let breakdown: EligibilityBreakdown;
      try {
        breakdown = await client.eligibility(club);
      } catch (error) {
        return failure(error instanceof Error ? error.message : String(error));
      }
      let truncated = false;
      const sides = breakdown.sides
        .filter((item) => !side || item.label.toLowerCase() === side.toLowerCase())
        .map((item) => {
          const all = item.players.map(verdict).filter((player) => !status || player.status === status);
          if (all.length > MAX_ROWS) truncated = true;
          return { label: item.label, teamName: item.teamName, summary: item.summary, players: all.slice(0, MAX_ROWS) };
        });
      return json({ club, sides, truncated: truncated ? `Showing ${MAX_ROWS} players per side; filter by status.` : undefined });
    },
  );

  server.registerTool(
    'search_players',
    {
      description: 'Find current-season players by name. Returns their CMS ids and the clubs they are in the record of.',
      inputSchema: { name: z.string().min(2).describe('Part of the name, case-insensitive') },
      annotations: readOnly,
    },
    async ({ name }) => {
      const text = name.toLowerCase();
      const { players } = await client.playerIndex();
      const found = Object.entries(players)
        .filter(([, player]) => player.name.toLowerCase().includes(text))
        .slice(0, 50)
        .map(([id, player]) => ({ id, name: player.name, clubs: player.clubs }));
      return json({ players: found });
    },
  );

  server.registerTool(
    'get_player',
    {
      description:
        "One player's current-season verdict on each side of each club they are in the record of, and their Locked Season history with `seasons: true`.",
      inputSchema: {
        id: z.string().describe('CMS player id from search_players'),
        seasons: z.boolean().optional().describe("Also give the player's verdicts in past (Locked) seasons"),
      },
      annotations: readOnly,
    },
    async ({ id, seasons }) => {
      const profile = await client.player(id);
      const past = seasons ? await client.playerSeasons(id) : undefined;
      if (!profile && !past?.length) return failure(`No player "${id}" in the published record.`);
      const entry = (club: { clubKey: string; clubName: string; verdicts: { sideLabel: string; player: PlayerEligibility }[] }) => ({
        club: club.clubKey,
        clubName: club.clubName,
        sides: club.verdicts.map((item) => ({ side: item.sideLabel, ...verdict(item.player) })),
      });
      return json({
        id,
        name: profile?.name ?? past?.[0]?.name,
        current: profile?.clubs.map(entry) ?? [],
        seasons: past?.map(({ season, slug, clubs }) => ({ season, slug, clubs: clubs.map(entry) })),
      });
    },
  );

  server.registerTool(
    'list_seasons',
    {
      description: 'The Locked Seasons published (newest first), and every season’s competitions with their ids.',
      inputSchema: { competitions: z.boolean().optional().describe('Include each season’s competitions') },
      annotations: readOnly,
    },
    async ({ competitions }) =>
      json({
        locked: await client.seasons(),
        competitions: competitions ? await client.competitions() : undefined,
      }),
  );

  server.registerTool(
    'get_competition',
    {
      description:
        "A competition's ladder (standings), fixtures and results, and scoring leaders. Fixtures can be filtered by team and status to keep the answer short.",
      inputSchema: {
        id: z.string().describe('Competition id from list_seasons with competitions: true'),
        team: z.string().optional().describe('Only fixtures with a team whose name contains this text'),
        played: z.boolean().optional().describe('true for results only, false for upcoming only'),
        leaders: z.number().int().min(0).max(50).optional().describe('How many scoring leaders to include (default 10)'),
      },
      annotations: readOnly,
    },
    async ({ id, team, played, leaders }) => {
      const file = await client.competition(id);
      if (!file) return failure(`No competition "${id}" is published.`);
      const text = team?.toLowerCase();
      const fixtures = file.fixtures
        .filter((item) => !text || [item.homeTeam.name, item.awayTeam.name].some((n) => n.toLowerCase().includes(text)))
        .filter((item) => {
          if (played === undefined) return true;
          const done = item.homeTeam.score !== '' && item.awayTeam.score !== '';
          return done === played;
        });
      return json({
        id: file.id,
        name: file.name,
        season: file.season,
        ladder: file.ladder,
        fixtures: fixtures.slice(0, MAX_ROWS),
        fixturesTotal: fixtures.length,
        leaders: { ...file.leaders, players: file.leaders.players.slice(0, leaders ?? 10) },
      });
    },
  );

  server.registerTool(
    'get_match',
    {
      description: "A played match's team sheets and events (tries, cards, substitutions), when the record has them.",
      inputSchema: {
        competition: z.string().describe('Competition id'),
        fixture: z.string().describe('Fixture id from get_competition'),
      },
      annotations: readOnly,
    },
    async ({ competition, fixture }) => {
      const match = await client.match(competition, fixture);
      return match ? json(match) : failure(`No match record for fixture "${fixture}" in competition "${competition}".`);
    },
  );

  return server;
}
