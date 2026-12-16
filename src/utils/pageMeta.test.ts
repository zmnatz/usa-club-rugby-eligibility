import { describe, expect, it } from 'bun:test';
import { canonicalPath, pageMeta, siteOrigin } from './pageMeta';

const tag = (meta: ReturnType<typeof pageMeta>, name: string) => meta.tags.find((item) => item.name === name)?.content;

describe('siteOrigin', () => {
  it('is the configured origin, without a path or trailing slash', () => {
    expect(siteOrigin('https://example.test/')).toBe('https://example.test');
    expect(siteOrigin(' https://example.test/some/path ')).toBe('https://example.test');
  });

  it('is empty when unset or not an http(s) address', () => {
    expect(siteOrigin(undefined)).toBe('');
    expect(siteOrigin('')).toBe('');
    expect(siteOrigin('not a url')).toBe('');
    expect(siteOrigin('javascript:alert(1)')).toBe('');
  });
});

describe('canonicalPath', () => {
  it('is the page without its query or fragment, with a trailing slash', () => {
    expect(canonicalPath('/club/albany/?tab=x#top')).toBe('/club/albany/');
    expect(canonicalPath('/club/albany')).toBe('/club/albany/');
    expect(canonicalPath('/')).toBe('/');
    expect(canonicalPath('')).toBe('/');
  });
});

describe('pageMeta', () => {
  const input = { title: 'Albany · USA Club Rugby Eligibility', description: 'Eligibility for Albany: 38 eligible.', asPath: '/club/albany/?filter=x' };

  it('has the title, description, canonical, og and twitter tags', () => {
    const meta = pageMeta({ ...input, origin: 'https://example.test' });
    expect(meta.canonical).toBe('https://example.test/club/albany/');
    expect(tag(meta, 'og:title')).toBe(input.title);
    expect(tag(meta, 'og:description')).toBe(input.description);
    expect(tag(meta, 'og:type')).toBe('website');
    expect(tag(meta, 'og:url')).toBe('https://example.test/club/albany/');
    expect(tag(meta, 'og:image')).toBe('https://example.test/share.png');
    expect(tag(meta, 'twitter:card')).toBe('summary_large_image');
  });

  it('emits no absolute address when the site origin is not set', () => {
    const meta = pageMeta({ ...input, origin: '' });
    expect(meta.canonical).toBeNull();
    expect(tag(meta, 'og:url')).toBeUndefined();
    expect(tag(meta, 'og:image')).toBeUndefined();
    expect(tag(meta, 'twitter:card')).toBe('summary');
    for (const item of meta.tags) expect(item.content).not.toMatch(/^https?:\/\/|undefined/);
    expect(tag(meta, 'og:title')).toBe(input.title);
  });

  it('never has an empty description', () => {
    expect(pageMeta({ ...input, description: '   ', origin: '' }).description).toContain('NCS player eligibility');
  });
});
