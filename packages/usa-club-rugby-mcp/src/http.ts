import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { PublishedClient } from '@zmnatz/usa-club-rugby-data';
import { createMcpServer } from './server.ts';

// The server over MCP's Streamable HTTP transport, as a function from a web `Request` to a
// `Response`, so a Next.js route handler or any fetch-style host can serve it. It is
// stateless: every tool is a read-only lookup, so a request gets its own server and no
// session outlives it, and replies are plain JSON rather than an event stream. That is what
// a serverless function can do, and a client that wants a stream isn't missing one.

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id',
};

function reply(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(CORS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function handleMcpRequest(request: Request, client: PublishedClient, version?: string): Promise<Response> {
  if (request.method === 'OPTIONS') return reply(new Response(null, { status: 204 }));
  if (request.method !== 'POST') {
    // No session to stream to or end, so GET and DELETE have nothing to do.
    return reply(
      new Response(
        JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed: POST JSON-RPC messages here.' }, id: null }),
        { status: 405, headers: { allow: 'POST, OPTIONS', 'content-type': 'application/json' } },
      ),
    );
  }
  const server = createMcpServer(client, version);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return reply(await transport.handleRequest(request));
  } finally {
    await server.close();
  }
}
