import { describe, expect, it } from 'bun:test';
import { render } from '@testing-library/react';
import { EligibilityLinksProvider } from './links.tsx';
import { PRINT_STYLES } from './print.tsx';

// No browser prints here, so this holds the rules a printout depends on. (The look was checked
// with print media emulated; see the pull request.)
const rules = PRINT_STYLES['@media print'] as unknown as Record<string, Record<string, string>>;
const selectorsOf = (key: string) => key.split(', ');

describe('the print rules', () => {
  const hidden = Object.entries(rules).find(([, style]) => style.display === 'none !important');

  it('hide what can only be clicked', () => {
    const selectors = selectorsOf(hidden?.[0] ?? '');
    for (const selector of ['.MuiTabs-root', '.MuiToggleButtonGroup-root', '.MuiButton-root', '.MuiTextField-root', '.MuiChip-clickable', 'a[href="#first-player"]']) {
      expect(selectors).toContain(selector);
    }
  });

  it('print black on white whatever the theme', () => {
    expect(rules['html, body'].backgroundColor).toContain('#fff');
    expect(rules['html, body'].color).toContain('#000');
  });

  it('keep tables as tables with a repeated header and unsplit rows', () => {
    expect(rules['.MuiTableHead-root'].display).toBe('table-header-group');
    expect(rules['.MuiTableRow-root'].breakInside).toBe('avoid');
  });

  it('tell statuses apart without color', () => {
    expect(rules['.MuiChip-colorWarning'].borderStyle).toContain('dashed');
    expect(rules['.MuiChip-colorError'].borderStyle).toContain('double');
  });
});

describe('EligibilityLinksProvider', () => {
  it('mounts the print rules once, for every component under it', () => {
    const routes = { club: (key: string) => key, player: (id: string) => id, methodology: () => '/m' };
    render(
      <EligibilityLinksProvider Link="a" routes={routes}>
        <p>hello</p>
      </EligibilityLinksProvider>,
    );
    // Emotion may insert rules through the CSSOM, so read both the text and the sheets' rules.
    const sheets = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText));
    const css = [...document.querySelectorAll('style')].map((style) => style.textContent).concat(sheets).join('');
    expect(css).toContain('@media print');
    expect(css).toContain('.MuiTabs-root');
  });
});
