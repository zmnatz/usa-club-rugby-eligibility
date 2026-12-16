import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

// The stylesheet's print block: no browser prints here, so this holds the rules a printout
// depends on. (The look was checked with print media emulated; see the pull request.)
const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
const print = css.slice(css.indexOf('@media print'));

describe('the print stylesheet', () => {
  it('hides what can only be clicked', () => {
    for (const selector of ['.ec-skip', '.ec-controls', '.ec-tabs', '.ec-btn', '.ec-subscribe']) {
      expect(print).toContain(selector);
    }
    expect(print).toMatch(/display: none !important/);
  });

  it('prints black on white whatever the screen scheme', () => {
    expect(print).toMatch(/--ec-bg: #fff/);
    expect(print).toMatch(/--ec-fg: #000/);
  });

  it('repeats a table header and keeps a row on one page', () => {
    expect(print).toContain('display: table-header-group');
    expect(print).toMatch(/\.ec-table tr[^{]*\{ break-inside: avoid/);
  });

  it('tells statuses apart without color', () => {
    expect(print).toContain('.ec-chip--warning { border-style: dashed');
    expect(print).toContain('.ec-chip--error { border-style: double');
  });

  it('does not print link addresses', () => {
    expect(print).not.toContain('attr(href)');
  });
});
