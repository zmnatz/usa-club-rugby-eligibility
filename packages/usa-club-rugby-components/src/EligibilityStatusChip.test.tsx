import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { EligibilityStatusChip } from './EligibilityStatusChip.tsx';

const chip = (eligible: boolean, pending: string[], cautions: string[], doubts: string[] = []) =>
  renderToStaticMarkup(<EligibilityStatusChip player={{ eligible, pending, cautions, doubts }} />);

describe('EligibilityStatusChip', () => {
  it('shows an ineligible player whose reasons more matches could undo as DOUBTFUL, in the red chip', () => {
    const html = chip(false, [], [], ['Needs 2 D3 matches (has 1); no more fixtures are listed, but there could be more not listed']);

    expect(html).toContain('DOUBTFUL');
    expect(html).toContain('MuiChip-colorError');
  });

  it('keeps INELIGIBLE for a player with no doubts, and ranks Doubtful above Caution', () => {
    expect(chip(false, [], [], [])).toContain('INELIGIBLE');
    expect(chip(true, [], ['One more upper-side match'])).toContain('CAUTION');
  });

  it('shows a cautioned player as CAUTION', () => {
    const html = chip(true, [], ['One more D1 match (3 played) loses D3 eligibility for the rest of the season']);

    expect(html).toContain('CAUTION');
    expect(html).toContain('MuiChip-colorWarning');
  });

  it('ranks Caution above On Track, which a player can still recover from', () => {
    expect(chip(true, ['Needs 1 more D3 match (1 fixture left)'], ['One more upper-side match'])).toContain('CAUTION');
  });

  it('ranks Ineligible above Caution', () => {
    expect(chip(false, [], ['One more upper-side match'])).toContain('INELIGIBLE');
  });

  it('leaves the other statuses as they were', () => {
    expect(chip(false, [], [])).toContain('INELIGIBLE');
    expect(chip(true, ['Needs 1 more D3 match (1 fixture left)'], [])).toContain('ON TRACK');
    expect(chip(true, [], [])).toContain('>ELIGIBLE<');
  });
});
