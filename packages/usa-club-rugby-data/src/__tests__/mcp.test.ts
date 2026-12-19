import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import type { PublishedClubFile } from '../data.ts';
import { createMcpServer } from '../mcp.ts';
import { createPublishedClient, memoryReader, type PublishedIndex } from '../published.ts';

const index: PublishedIndex = {
  generatedAt: '2026-11-07T00:00:00.000Z',
  season: '2026/2027',
  clubs: [{ key: 'nova', name: 'NOVA', sides: [{ teamName: 'NOVA MD1', label: 'D1' }] }],
};

const snapshot: PublishedClubFile = {
  generatedAt: '2026-11-07T00:00:00.000Z',
  season: '2026/2027',
  rows: [
    {
      playerId: 'p1',
      firstName: 'Ann',
      lastName: 'Test',
      lastRegistered: '',
      teamName: 'NOVA MD1',
      competition: 'Capital Men D1',
      appearances: 3,
      played: 3,
      substitute: 0,
      rounds: {},
    },
  ],
  gaps: [],
};

const files = {
  'index.json': index,
  'fixtures.json': { fixtures: [] },
  'clubs/nova.json': snapshot,
  'players.json': { season: '2026/2027', players: { p1: { name: 'Ann Test', clubs: ['nova'] } } },
  'competitions.json': { seasons: [] },
};

async function connect() {
  const server = createMcpServer(createPublishedClient({ read: memoryReader(files) }));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

const call = async (name: string, args: Record<string, unknown>) => {
  const result = (await (await connect()).callTool({ name, arguments: args })) as {
    isError?: boolean;
    content: { text: string }[];
  };
  return { isError: result.isError, data: JSON.parse(result.content[0].text.startsWith('{') ? result.content[0].text : 'null'), text: result.content[0].text };
};

describe('the MCP server', () => {
  it('offers only read-only tools', async () => {
    const { tools } = await (await connect()).listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'get_club_eligibility',
      'get_competition',
      'get_match',
      'get_player',
      'list_clubs',
      'list_seasons',
      'search_players',
    ]);
    expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);
  });

  it('lists and filters clubs', async () => {
    expect((await call('list_clubs', {})).data.clubs).toEqual([{ key: 'nova', name: 'NOVA', sides: ['D1'] }]);
    expect((await call('list_clubs', { search: 'zzz' })).data.clubs).toEqual([]);
  });

  it("gives a club's verdicts and filters by status", async () => {
    const all = await call('get_club_eligibility', { club: 'nova' });
    expect(all.data.sides[0].players[0]).toMatchObject({ playerId: 'p1', status: expect.any(String) });
    const none = await call('get_club_eligibility', { club: 'nova', status: 'caution', side: 'd1' });
    expect(none.data.sides[0].players.every((p: { status: string }) => p.status === 'caution')).toBe(true);
  });

  it('reports an unknown club as an error', async () => {
    const result = await call('get_club_eligibility', { club: 'nope' });
    expect(result.isError).toBe(true);
    expect(result.text).toContain('nope');
  });

  it('finds a player by name and reads their verdicts', async () => {
    expect((await call('search_players', { name: 'ann' })).data.players).toEqual([
      { id: 'p1', name: 'Ann Test', clubs: ['nova'] },
    ]);
    const player = await call('get_player', { id: 'p1' });
    expect(player.data.current[0]).toMatchObject({ club: 'nova', sides: [{ side: 'D1', playerId: 'p1' }] });
    expect((await call('get_player', { id: 'missing' })).isError).toBe(true);
  });

  it('reports an unpublished competition as an error', async () => {
    expect((await call('get_competition', { id: 'x' })).isError).toBe(true);
  });
});
