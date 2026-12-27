import { describe, expect, it } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';

/** A PNG's width and height, from its header. */
function imageSize(file: string): { width: number; height: number } {
  const data = readFileSync(file);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
const worker = readFileSync('public/sw.js', 'utf8');

describe('the web app manifest', () => {
  it('has what a phone needs to install the site', () => {
    expect(manifest.name).toBe('USA Club Rugby Eligibility');
    expect(manifest.short_name.length).toBeLessThanOrEqual(12);
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('standalone');
  });

  it('points at icons that exist, at the sizes they say', () => {
    for (const icon of manifest.icons) {
      const file = `public${icon.src}`;
      expect(existsSync(file)).toBe(true);
      const { width, height } = imageSize(file);
      expect(`${width}x${height}`).toBe(icon.sizes);
    }
    expect(manifest.icons.some((icon: { purpose: string }) => icon.purpose === 'maskable')).toBe(true);
  });

  it('has shortcuts to pages that end in a slash, as the site serves them', () => {
    for (const shortcut of manifest.shortcuts) expect(shortcut.url).toMatch(/\/$/);
  });
});

/** `sw.js` run with its own caches, network and clock. */
function startWorker() {
  const listeners = new Map<string, (event: object) => void>();
  const stores = new Map<string, Map<string, Response>>();
  const requested: string[] = [];
  let now = 1_000_000;
  const caches = {
    async open(name: string) {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        match: async (key: string) => store.get(key)?.clone(),
        put: async (key: string, response: Response) => void store.set(key, response),
        keys: async () => [...store.keys()],
        delete: async (key: string) => store.delete(key),
      };
    },
  };
  const self = {
    addEventListener: (type: string, listener: (event: object) => void) => void listeners.set(type, listener),
    skipWaiting: async () => {},
  };
  const fetch = async (path: string) => {
    requested.push(path);
    return new Response(JSON.stringify({ generatedAt: '2026-01-01' }));
  };
  new Function('self', 'caches', 'fetch', 'Date', worker)(self, caches, fetch, { now: () => now });
  const send = async (type: string, data?: object) => {
    let done: Promise<unknown> = Promise.resolve();
    listeners.get(type)?.({ data, waitUntil: (promise: Promise<unknown>) => (done = promise) });
    await done;
  };
  return {
    requested,
    send,
    visit: (more: object = {}) => send('message', { type: 'nightly-data', favorites: [], players: [], ...more }),
    wait: (minutes: number) => (now += minutes * 60 * 1000),
  };
}

describe('the service worker', () => {
  it('fetches ahead only files the data build publishes and pages the site serves', () => {
    const list = worker.match(/const NIGHTLY = \[([\s\S]*?)\];/)?.[1] ?? '';
    const paths = [...list.matchAll(/'([^']+)'/g)].map((match) => match[1] ?? '');
    expect(paths).toContain('/data/index.json');
    for (const path of paths) {
      if (path.startsWith('/data/')) expect(['index.json', 'players.json', 'competitions.json']).toContain(path.slice(6));
      else expect(path).toMatch(/\/$/);
    }
  });

  it('fetches nothing ahead on a first visit', async () => {
    const phone = startWorker();
    await phone.send('install');
    await phone.visit();
    await phone.visit();
    expect(phone.requested).toEqual([]);
  });

  it('fetches ahead on a return visit, once for each night of data', async () => {
    const phone = startWorker();
    await phone.visit();
    phone.wait(31);
    await phone.visit();
    expect(phone.requested).toContain('/data/players.json');
    phone.requested.length = 0;
    await phone.visit();
    expect(phone.requested).toEqual(['/data/index.json']);
  });

  it('fetches ahead at once in the installed site', async () => {
    const phone = startWorker();
    await phone.visit({ installed: true });
    expect(phone.requested).toContain('/data/players.json');
  });

  it('fetches ahead once a favorite is added', async () => {
    const phone = startWorker();
    await phone.visit();
    await phone.send('message', { type: 'favorites', favorites: ['example'], players: [] });
    expect(phone.requested).toContain('/data/players.json');
    expect(phone.requested).toContain('/club/example/');
  });

  it('refreshes in the background only for someone who opened the site in the last two weeks', () => {
    expect(worker).toContain('const IDLE_MS = 14 * 24 * 60 * 60 * 1000;');
    expect(worker).toContain("event.waitUntil(backgroundRefresh())");
    expect(worker).toContain('connection?.saveData');
  });

  it('leaves other sites and the MCP server to the browser', () => {
    expect(worker).toContain('url.origin !== self.location.origin');
    expect(worker).toContain("url.pathname.startsWith('/mcp')");
  });

  it('keeps the pages of favorite clubs and players, checking each key', () => {
    expect(worker).toContain('`/club/${key}/`');
    expect(worker).toContain('`/player/${id}/`');
    expect(worker).toContain('/^[a-z0-9-]+$/');
    expect(worker).toContain('/^[A-Za-z0-9_-]+$/');
  });
});
