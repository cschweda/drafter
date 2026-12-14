// What search engines and link previews say about drafter.dev. The page's
// loading template (app/spa-loading-template.html) repeats the description
// as plain HTML; the end-to-end tests keep the two in step.
export const SITE_URL = 'https://drafter.dev';
export const SITE_TITLE = 'Drafter: Fountain-first screenplays, plays, and novels';
export const SITE_DESCRIPTION =
  // Kept under about 145 characters: a search result cuts a description near 920px, which is where
  // 159 characters ended (2026-12-14). What matters most is first, so a cut costs the least.
  'Free, no account. Write screenplays and stage plays in Fountain, novels in Markdown; export PDF and Final Draft. Formatted pages as you type.';
/** When Drafter was first released (v0.1.0): the site's and the app's `datePublished`. */
export const SITE_PUBLISHED = '2026-10-26';
export const OG_IMAGE = `${SITE_URL}/og-image.png`;
