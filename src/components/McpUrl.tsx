import type { ReactNode } from 'react';
import { useOrigin } from './useOrigin';

// The MCP server's address on the deploy being viewed, which only the browser knows, so it
// reads "https://<this site>/mcp/" until then (and for a deploy preview shows the preview's).
const MCP_PATH = '/mcp/';

function useMcpUrl(): string {
  const origin = useOrigin();
  return `${origin || 'https://<this site>'}${MCP_PATH}`;
}

export function McpUrl() {
  return <code>{useMcpUrl()}</code>;
}

/** A code block whose `{url}` is the server's address. */
export function McpSnippet({ children }: { children: ReactNode }) {
  const url = useMcpUrl();
  return (
    <pre>
      <code>{String(children).replaceAll('{url}', url)}</code>
    </pre>
  );
}
