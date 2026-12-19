import { describe, expect, it } from 'bun:test';
import { createPublishedClient, memoryReader, type PublishedIndex } from '@zmnatz/usa-club-rugby-data';
import { handleMcpRequest } from './http.ts';

const index: PublishedIndex = {
  generatedAt: '2026-11-07T00:00:00.000Z',
  season: '2026/2027',
  clubs: [{ key: 'nova', name: 'NOVA', sides: [{ teamName: 'NOVA MD1', label: 'D1' }] }],
};
const client = createPublishedClient({ read: memoryReader({ 'index.json': index }) });

const post = (body: unknown) =>
  handleMcpRequest(
    new Request('https://site.test/mcp/', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify(body),
    }),
    client,
  );

describe('handleMcpRequest', () => {
  it('answers a tool call with plain JSON and no session', async () => {
    const response = await post({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'list_clubs', arguments: {} },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('mcp-session-id')).toBeNull();
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    const { result } = (await response.json()) as { result: { content: { text: string }[] } };
    expect(JSON.parse(result.content[0].text).clubs).toEqual([{ key: 'nova', name: 'NOVA', sides: ['D1'] }]);
  });

  it('serves each request on its own, with no initialize first', async () => {
    const list = (await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json()) as {
      result: { tools: { name: string }[] };
    };
    expect(list.result.tools.map((tool) => tool.name)).toContain('get_club_eligibility');
  });

  it('refuses a GET, which would open a stream, and allows the CORS preflight', async () => {
    const get = await handleMcpRequest(new Request('https://site.test/mcp/'), client);
    expect(get.status).toBe(405);
    expect(get.headers.get('allow')).toBe('POST, OPTIONS');
    const preflight = await handleMcpRequest(new Request('https://site.test/mcp/', { method: 'OPTIONS' }), client);
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-headers')).toContain('mcp-protocol-version');
  });
});
