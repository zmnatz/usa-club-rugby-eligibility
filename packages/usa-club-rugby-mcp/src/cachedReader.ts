import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { DEFAULT_PUBLISHED_URL, MissingPublishedFile, type PublishedReader } from '@zmnatz/usa-club-rugby-data';

// The published files change once a night, so a session shouldn't download them again.
// Each file is kept on disk with its ETag and the `generatedAt` of the index it came from.
// A file read under the same `generatedAt` is served with no request; under a newer one it
// is revalidated with If-None-Match, which costs a few hundred bytes when it hasn't changed.

export interface CachedReaderOptions {
  /** Where files are kept. Each base URL gets its own directory below it. */
  dir?: string;
  /** The published data directory's URL. Defaults to the reference deployment's. */
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  /** Called when a file couldn't be checked and the copy on disk was used. */
  onStale?: (file: string, error: unknown) => void;
}

interface Meta {
  etag: string | null;
  /** The index's `generatedAt` when the file was last known to be current. */
  generatedAt: string;
}

/** `$XDG_CACHE_HOME/usa-club-rugby-mcp`, else `~/.cache/usa-club-rugby-mcp`. */
export function defaultCacheDir(): string {
  const root = process.env.XDG_CACHE_HOME || path.join(homedir(), '.cache');
  return path.join(root, 'usa-club-rugby-mcp');
}

/** Reads the published files over HTTP, keeping them on disk between sessions. */
export function cachedReader({
  dir = defaultCacheDir(),
  baseUrl = DEFAULT_PUBLISHED_URL,
  fetch: fetcher = globalThis.fetch,
  onStale,
}: CachedReaderOptions = {}): PublishedReader {
  const root = baseUrl.replace(/\/+$/, '');
  const home = path.join(dir, createHash('sha256').update(root).digest('hex').slice(0, 12));

  const locate = (file: string) => {
    const body = path.resolve(home, file);
    if (!body.startsWith(`${home}${path.sep}`)) throw new Error(`Refusing to cache "${file}" outside ${home}.`);
    return { body, meta: `${body}.meta` };
  };

  async function load(file: string): Promise<{ text: string; meta: Meta } | null> {
    const where = locate(file);
    try {
      const [text, meta] = await Promise.all([readFile(where.body, 'utf8'), readFile(where.meta, 'utf8')]);
      JSON.parse(text); // a half-written or damaged entry is as good as none
      return { text, meta: JSON.parse(meta) as Meta };
    } catch {
      await forget(file);
      return null;
    }
  }

  async function forget(file: string) {
    const where = locate(file);
    await Promise.all([rm(where.body, { force: true }), rm(where.meta, { force: true })]);
  }

  // Written under a temporary name and renamed, so a second session never reads half a file.
  async function save(file: string, text: string, meta: Meta) {
    const where = locate(file);
    await mkdir(path.dirname(where.body), { recursive: true });
    const temporary = `${where.body}.${process.pid}.tmp`;
    await writeFile(temporary, text);
    await writeFile(`${where.meta}.tmp`, JSON.stringify(meta));
    await rename(temporary, where.body);
    await rename(`${where.meta}.tmp`, where.meta);
  }

  /** Asks the site for the file, sending the cached ETag; a 304 gives back the cached text. */
  async function fetchFile(file: string, cached: { text: string; meta: Meta } | null) {
    const headers: Record<string, string> = {};
    if (cached?.meta.etag) headers['If-None-Match'] = cached.meta.etag;
    const response = await fetcher(`${root}/${file}`, { headers });
    if (response.status === 304 && cached) return { text: cached.text, etag: cached.meta.etag };
    if (response.status === 404) {
      await forget(file);
      throw new MissingPublishedFile(file);
    }
    if (!response.ok) throw new Error(`${root}/${file}: ${response.status}`);
    const text = await response.text();
    JSON.parse(text);
    return { text, etag: response.headers.get('etag') };
  }

  /** The cached copy, when the site couldn't be reached. A missing file is still missing. */
  const stale = async (file: string, error: unknown) => {
    if (error instanceof MissingPublishedFile) throw error;
    const cached = await load(file);
    if (!cached) throw error;
    onStale?.(file, error);
    return { text: cached.text, etag: cached.meta.etag };
  };

  // The index says which night's data is current. It is checked once per session; every
  // other file is current when it was cached under the same `generatedAt`.
  let current: Promise<{ text: string; generatedAt: string }> | undefined;
  function index() {
    current ??= (async () => {
      const cached = await load('index.json');
      const { text, etag } = await fetchFile('index.json', cached).catch((error) => stale('index.json', error));
      const { generatedAt } = JSON.parse(text) as { generatedAt: string };
      await save('index.json', text, { etag, generatedAt }).catch(() => undefined);
      return { text, generatedAt };
    })();
    current.catch(() => {
      current = undefined;
    });
    return current;
  }

  return async (file) => {
    if (file === 'index.json') return JSON.parse((await index()).text);
    const { generatedAt } = await index();
    const cached = await load(file);
    if (cached?.meta.generatedAt === generatedAt) return JSON.parse(cached.text);
    const { text, etag } = await fetchFile(file, cached).catch((error) => stale(file, error));
    await save(file, text, { etag, generatedAt }).catch(() => undefined);
    return JSON.parse(text);
  };
}
