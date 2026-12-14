import type { PageColor, PreviewPaper } from './settings';

/** Page colour's choices, as Settings names them. */
export const PAGE_COLOR_NAMES: Readonly<Record<PageColor, string>> = {
  paper: 'Paper',
  bright: 'Bright white',
  soft: 'Soft white',
  cream: 'Cream',
  dark: 'Dark',
};

/** Preview paper's choices, as Settings and the Markdown question name them. */
export const PREVIEW_PAPER_NAMES: Readonly<Record<PreviewPaper, string>> = {
  none: 'No paper',
  paper: PAGE_COLOR_NAMES.paper,
  bright: PAGE_COLOR_NAMES.bright,
  soft: PAGE_COLOR_NAMES.soft,
  cream: PAGE_COLOR_NAMES.cream,
};
