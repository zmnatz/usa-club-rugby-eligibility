import { GlobalStyles } from '@mui/material';

// Print: the HTML package's `@media print` block, in MUI's terms. A report prints as a clean
// sheet: nothing to click, black on white, tables that repeat their header and keep a row on
// one page, and statuses told apart without color. These are global rules on MUI's own,
// stable class names, so every component under the provider prints this way without touching
// its screen styles. `EligibilityLinksProvider` renders them once.

/** What can only be clicked: tabs, filter and sort controls, buttons (export, "Show all", the
 *  side jump links), day jump chips, the skip link and a Subscribe section. */
const HIDDEN = [
  '.MuiTabs-root',
  '.MuiToggleButtonGroup-root',
  '.MuiButton-root',
  '.MuiTextField-root',
  '.MuiFormControl-root',
  '.MuiAutocomplete-root',
  '.MuiTableSortLabel-icon',
  '.MuiChip-clickable',
  'a[href="#first-player"]',
  '.MuiAccordion-root[aria-label="Subscribe"]',
].join(', ');

export const PRINT_STYLES = {
  '@media print': {
    // Light, whatever the theme's mode.
    'html, body': { backgroundColor: '#fff !important', color: '#000 !important' },
    '.MuiPaper-root': { backgroundColor: '#fff !important', color: '#000 !important', boxShadow: 'none !important', borderColor: '#666 !important' },
    '.MuiTypography-root, .MuiTableCell-root, .MuiLink-root': { color: '#000 !important' },
    [HIDDEN]: { display: 'none !important' },

    // Tables stay tables, with their header on each page and no row split across two.
    '.MuiTableContainer-root': { overflow: 'visible !important' },
    '.MuiTableHead-root': { display: 'table-header-group' },
    '.MuiTableRow-root': { breakInside: 'avoid' },

    // A status is a bordered word: dashed for on track and caution, double for ineligible and
    // doubtful, solid for eligible, so the three read apart in greyscale.
    '.MuiChip-root': { backgroundColor: '#fff !important', color: '#000 !important', border: '1px solid #000 !important' },
    '.MuiChip-colorWarning': { borderStyle: 'dashed !important' },
    '.MuiChip-colorError': { borderStyle: 'double !important', borderWidth: '3px !important' },
  },
} as const;

/** Mounts the print rules. Rendered by `EligibilityLinksProvider`, so a host adds nothing. */
export function PrintStyles() {
  return <GlobalStyles styles={PRINT_STYLES} />;
}
