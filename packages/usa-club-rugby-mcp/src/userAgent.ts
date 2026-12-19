/** The name this package sends with every request, so the site's analytics can tell its traffic from the site's own functions (which also call themselves `node`). It carries no information about the user or their machine. */
export const userAgent = (version: string | undefined) => `usa-club-rugby-mcp/${version ?? 'dev'}`;

/** A `fetch` that sends `agent` as the User-Agent of every request. */
export function fetchAs(agent: string, fetcher: typeof globalThis.fetch = globalThis.fetch): typeof globalThis.fetch {
  return ((input, init) => {
    const headers = new Headers(init?.headers);
    headers.set('User-Agent', agent);
    return fetcher(input, { ...init, headers });
  }) as typeof globalThis.fetch;
}
