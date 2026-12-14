import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUPPORT_ON, SUPPORT_PAGE } from './app/about/support';
import { DOWNLOAD_PAGE, HELP_PAGES } from './app/commands/data';
import { findDuplicateIds, moduleFolders, moduleIconNames } from './scripts/modules.mjs';
import { PLAUSIBLE_INIT, PLAUSIBLE_SRC } from './scripts/plausible.mjs';
import { TOUR_ICONS } from './scripts/tour-icons.mjs';
import { buildCommit, drafterVersion } from './scripts/version.mjs';
import { OG_IMAGE, SITE_DESCRIPTION, SITE_PUBLISHED, SITE_TITLE, SITE_URL } from './site';
import { AUTHOR, siteJsonLd } from './site-data';

/** The workspace packages, at the repository root. */
const PACKAGES = fileURLToPath(new URL('../../packages', import.meta.url));
/**
 * `decode-named-character-reference`'s plain build (`index.js`, not its `browser` one), found
 * from the Markdown parser that depends on it, in `@drafter/markdown` (the alias below says why).
 */
const ENTITIES = join(
  dirname(
    createRequire(
      `${realpathSync(fileURLToPath(new URL('../../packages/markdown/node_modules/mdast-util-from-markdown', import.meta.url)))}/`,
    ).resolve('decode-named-character-reference'),
  ),
  'index.js',
);
/** The script modules, at the repository root: a folder each, with an `index.ts` (modules/README.md). */
const MODULES = fileURLToPath(new URL('../../modules', import.meta.url));
// The icons the modules name: the icon bundle is built from the app's own files, and the modules
// are outside them. (A build has no network to fetch an icon from, and the CSP forbids it.)
const TEST_MODULES = process.env.DRAFTER_TEST_MODULES === '1';
// `DRAFTER_DESKTOP=1` builds the web app for the desktop app (apps/desktop), which serves these
// same files from inside itself: no service worker or web app manifest (its files are local, and
// updates come from its own updater), and `__DRAFTER_DESKTOP__` true, so `app/desktop.ts` honours
// the desktop app's bridge. drafter.dev's build is unchanged.
const DESKTOP = process.env.DRAFTER_DESKTOP === '1';
// drafter.dev counts visits with Plausible (the maintainer, 2026-11-02): no cookies, nothing about
// the visitor or their script. Only the site's own build turns it on (`DRAFTER_ANALYTICS=plausible`
// in netlify.toml): never the desktop app, a local or test build, or a self-hosted copy.
// scripts/csp.mjs allows plausible.io in the policy only when a page loads it, and every event
// is cut down to the page and the site before it goes (scripts/plausible.mjs).
const PLAUSIBLE = process.env.DRAFTER_ANALYTICS === 'plausible' && !DESKTOP;
// Report a problem / Suggest an idea can send by email through drafter.dev's own Netlify Function
// (netlify/report.mjs, through Resend; the maintainer, 2026-11-09). Only the site's build offers it
// (`DRAFTER_REPORTS=email` in netlify.toml): never the desktop app, a local or test build, or a
// self-hosted copy, which have no such function. Even then, the dialog shows Send email only once
// the function says the Resend settings are there.
const REPORT_EMAIL = process.env.DRAFTER_REPORTS === 'email' && !DESKTOP;
const moduleIcons = await moduleIconNames(MODULES);
// About Drafter (Help): the version (the desktop app's, which Electron reports there too) and the
// commit being built, when git can say (scripts/version.mjs).
const VERSION = drafterVersion();
const COMMIT = buildCommit();

export default defineNuxtConfig({
  compatibilityDate: '2026-10-25',
  // The sample scripts live at the repository root, in samples/.
  alias: { '#samples': fileURLToPath(new URL('../../samples', import.meta.url)) },
  // components/ui/ holds the shared pieces (DButton, DSegmented, DDialog): named by their file, as
  // every other component is, not prefixed with their folder.
  components: [{ path: '~/components', pathPrefix: false }],
  modules: ['@nuxt/ui', 'nuxt-guided-tour', ...(DESKTOP ? [] : ['@vite-pwa/nuxt'])],
  // The guided tour (app/tour/tour.config.ts). The highlight is the brand's goldenrod. The module's inline
  // `<style>` for it is fixed text at build time, which `style-src 'unsafe-inline'` allows (Plan 1).
  guidedTour: { highlightColor: '#E5B04A', highlightColorBright: '#F2CB7A' },
  // Offline use and updates (Phase 1 design §11; docs/DECISIONS.md, `apps/web`). The worker
  // precaches the app's own files and nothing else: no runtime caching, so nothing is fetched or
  // stored on the writer's behalf after the first visit. A new version waits ('prompt') until the
  // writer chooses Reload (components/UpdatePrompt.vue); the module's own client plugin is off,
  // and plugins/service-worker.client.ts registers the worker instead.
  pwa: {
    registerType: 'prompt',
    client: { registerPlugin: false, installPrompt: false, periodicSyncForUpdates: 0 },
    devOptions: { enabled: false },
    manifest: {
      name: 'Drafter',
      short_name: 'Drafter',
      description: SITE_DESCRIPTION,
      lang: 'en',
      id: '/',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#0F1013',
      theme_color: '#0F1013',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      // Every file the app needs, by extension: the shell (HTML), scripts and styles (the lazy and
      // worker chunks are in `_nuxt/` with the rest), Inter Tight and Courier Prime, the icons,
      // and the spelling dictionaries (`dictionaries/<language>/index.{aff,dic}`, about 1.1 MB,
      // each well under Workbox's 2 MiB limit) (the manifest is added by the plugin itself, once).
      // The licence files the Third-party licences page links (`licenses/*.txt` and the fonts'
      // `OFL.txt`, about 42 KB) are cached too, so its links work offline; no other `.txt` is. A
      // page added under /docs/ is matched by `**/*.html`.
      globPatterns: [
        '**/*.{js,css,html,woff2,ttf,png,svg,ico,aff,dic}',
        'licenses/*.txt',
        'fonts/*/OFL.txt',
      ],
      // Not part of the app: the social-sharing image, and the hosting fallbacks (200.html is the
      // shell again; 404.html is for a link that matches nothing).
      globIgnores: ['og-image.png', '200.html', '404.html'],
      // A navigation the worker has no page for gets the app's shell, so a reload works offline at
      // any address the app is used at. Not for a path that names a file (`/og-image.png`,
      // `/404.html`): those are files, not the app. The
      // documentation pages are their own pages (`/docs/...`, precached by `**/*.html`), not the app.
      navigateFallback: '/',
      navigateFallbackDenylist: [/\/[^/?]+\.[^/]+$/, /^\/docs(\/|$)/],
      // A prerendered page fetches its payload with a build id in the query (`_payload.json?_b=...`):
      // the cached file answers it, so the page doesn't fail to hydrate offline (Workbox's
      // defaults, `utm_*` and `fbclid`, are kept).
      ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^_b$/],
      runtimeCaching: [],
      cleanupOutdatedCaches: true,
      // The first visit's page is controlled by the worker once it is active, so its lazy chunks
      // (the Markdown mode) come from the cache. A later update waits for the writer ('prompt').
      clientsClaim: true,
      skipWaiting: false,
    },
  },
  // The module's components use `ref`, `computed`, and the like without importing them, as Nuxt's
  // auto-imports allow in an app's own files; Nuxt leaves `node_modules` out of that unless told.
  imports: { transform: { include: [/nuxt-guided-tour/] } },
  css: ['~/assets/css/main.css'],
  // Fonts are self-hosted (main.css), and icons are bundled into the build:
  // nothing is fetched from another site at runtime.
  ui: { fonts: false },
  colorMode: { preference: 'dark', fallback: 'dark' },
  // The scan reads `.vue`, `.md`, and the like by default, and not `.ts`: an icon named only in a
  // `.ts` file (the document types' `newIcon`s in `editor/template.ts`) was left out of the bundle,
  // and drew nothing. `scripts/check-build.mjs` checks the bundle after a build.
  icon: {
    provider: 'none',
    clientBundle: {
      scan: { globInclude: ['**/*.{vue,jsx,tsx,md,mdc,mdx,yml,yaml,ts}'] },
      // The modules' icons, and the tour's Heroicons (scripts/tour-icons.mjs).
      icons: [...moduleIcons, ...TOUR_ICONS],
    },
  },
  // The Drafter packages resolve to their TypeScript, so the build compiles it and never reads a
  // stale `dist/`. This is an alias for those packages alone: a global `source` export condition
  // would reach every dependency, and some (`@internationalized/date`, from Nuxt UI) list it first.
  // A subpath such as `@drafter/render-html/style.css` isn't matched, and resolves as usual.
  vite: {
    // `DRAFTER_TEST_MODULES=1` (set by `pnpm e2e`) puts the test module in the build. Without it the
    // constant is false, the module is dead code, and no production bundle has it.
    // `__DRAFTER_DESKTOP__` the same way, from `DRAFTER_DESKTOP=1`.
    define: {
      __DRAFTER_TEST_MODULES__: JSON.stringify(TEST_MODULES),
      __DRAFTER_DESKTOP__: JSON.stringify(DESKTOP),
      __DRAFTER_REPORT_EMAIL__: JSON.stringify(REPORT_EMAIL),
      __DRAFTER_VERSION__: JSON.stringify(VERSION),
      __DRAFTER_COMMIT__: JSON.stringify(COMMIT?.commit ?? ''),
      __DRAFTER_COMMIT_DATE__: JSON.stringify(COMMIT?.date ?? ''),
    },
    plugins: [
      {
        // Two modules with one id are a build error, naming both folders. (A module that builds
        // its id some other way is caught when the app starts instead.)
        name: 'drafter-modules',
        async buildStart() {
          await findDuplicateIds(await moduleFolders(MODULES), MODULES);
        },
      },
    ],
    resolve: {
      alias: [
        // The Markdown parser decodes character references (`&amp;`) with the package
        // `decode-named-character-reference`, whose `browser` build asks the DOM (`document`) at
        // load, which a worker hasn't got: the export worker and the Preview's worker failed with
        // it, in every build and under `nuxt dev`. Everywhere (the page, the workers, dev, the
        // build, the desktop app) it takes the package's own table (`index.js`) instead, the same
        // decoding without the DOM (about 29 KB more in the lazy parser chunk).
        { find: /^decode-named-character-reference$/, replacement: ENTITIES },
        // `@drafter/markdown`'s parser-free subpaths, which the renderers import, from source too.
        {
          find: /^@drafter\/markdown\/(notes|words)$/,
          replacement: `${PACKAGES}/markdown/src/$1.ts`,
        },
        {
          find: /^@drafter\/(archive|cast|cm-fountain|compare|fdx|fountain|history|layout|lint|markdown|notes|novel|outline|render-docx|render-html|render-html-file|render-pdf|render-text|spell|story-atlas|templates|production)$/,
          replacement: `${PACKAGES}/$1/src/index.ts`,
        },
      ],
    },
  },
  // The editor runs in the browser; `/` is prerendered as a shell that
  // carries the metadata and the loading template's description. The help pages (`/docs/...`,
  // Phase 1 design §4.5) are prerendered with their content, so they read without JavaScript.
  routeRules: {
    '/': { ssr: false },
    '/docs/**': { prerender: true, ssr: true },
    // The Story Atlas was the story map until v0.28.0: its old address still leads to it.
    '/docs/story-map': { redirect: '/docs/story-atlas/' },
  },
  // Always plain static files in .output/public. On Netlify, Nitro would
  // otherwise pick its netlify-static preset and write dist/ instead, which
  // netlify.toml's publish directory and scripts/csp.mjs don't read.
  nitro: {
    preset: 'static',
    prerender: {
      routes: [
        '/docs',
        ...HELP_PAGES.map((page) => page.path),
        DOWNLOAD_PAGE.path,
        '/docs/story-map',
      ],
    },
  },
  hooks: {
    // A build without the maintainer's Ko-fi page has no Support page (app/about/support.ts): its
    // route is taken out, so nothing prerenders it and its address is a 404 like any other.
    'pages:extend'(pages) {
      if (SUPPORT_ON) return;
      const at = pages.findIndex((page) => page.path === SUPPORT_PAGE.path);
      if (at >= 0) pages.splice(at, 1);
    },
    // The desktop build has no PWA module, so the plugin that registers its worker (and imports
    // the module's `virtual:pwa-register`) is left out.
    'app:resolve'(app) {
      if (DESKTOP) {
        app.plugins = app.plugins.filter(
          (plugin) => !plugin.src.endsWith('/plugins/service-worker.client.ts'),
        );
      }
    },
    // The module turns each prerendered `docs/x/index.html` into the precache entry `docs/x`, which
    // answers `/docs/x` and not `/docs/x/`; the worker's page fallback leaves `/docs` alone, so the
    // address with the slash would be a network error offline. Each page is listed under both
    // (same revision). scripts/check-build.mjs checks that they are.
    'pwa:beforeBuildServiceWorker'(options) {
      const workbox = options.workbox as {
        manifestTransforms?: Array<
          (entries: Array<{ url: string; revision?: string | null; size?: number }>) => unknown
        >;
      };
      workbox.manifestTransforms = [
        ...(workbox.manifestTransforms ?? []),
        async (entries) => ({
          manifest: [
            ...entries,
            ...entries
              .filter((entry) => /^docs(\/[^/.]+)?$/.test(entry.url))
              .map((entry) => ({ ...entry, url: `${entry.url}/` })),
          ],
          warnings: [],
        }),
      ];
    },
  },
  devtools: { enabled: false },
  telemetry: false,
  app: {
    head: {
      // The browser's own spellcheck is off on every field, by inheritance: Chrome's Enhanced spell
      // check and Edge's Microsoft Editor send what is typed to Google or Microsoft, and notes, cards,
      // and scene details hold the script's words (privacy audit, 2026-11-03). Drafter's own
      // spellcheck runs on the device; Report a problem turns the browser's back on for its fields.
      // (Unhead's type for the root's attributes doesn't list `spellcheck`, a global HTML attribute.)
      htmlAttrs: { lang: 'en', ...({ spellcheck: 'false' } as Record<string, string>) },
      title: SITE_TITLE,
      meta: [
        { name: 'description', content: SITE_DESCRIPTION },
        { name: 'author', content: AUTHOR },
        { name: 'theme-color', content: '#0F1013' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Drafter' },
        { property: 'og:title', content: SITE_TITLE },
        { property: 'og:description', content: SITE_DESCRIPTION },
        { property: 'og:url', content: `${SITE_URL}/` },
        { property: 'og:image', content: OG_IMAGE },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:alt', content: SITE_TITLE },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: SITE_TITLE },
        { name: 'twitter:description', content: SITE_DESCRIPTION },
        { name: 'twitter:image', content: OG_IMAGE },
        // When the site was first published and when it last changed (the commit it was built
        // from), as meta tags too: some readers look for these and not in the JSON-LD's graph.
        { property: 'article:published_time', content: SITE_PUBLISHED },
        ...(COMMIT?.date ? [{ property: 'article:modified_time', content: COMMIT.date }] : []),
      ],
      link: [
        { rel: 'canonical', href: `${SITE_URL}/` },
        // Keyed: while the script has unsaved changes, the app swaps both for the icon with a red dot
        // (pages/index.vue).
        { key: 'icon-ico', rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
        { key: 'icon-svg', rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        ...(DESKTOP ? [] : [{ rel: 'manifest' as const, href: '/manifest.webmanifest' }]),
      ],
      script: [
        // What the site is, for search engines and AI assistants (site-data.ts).
        { type: 'application/ld+json', innerHTML: siteJsonLd(VERSION, COMMIT?.date) },
        ...(PLAUSIBLE ? [{ src: PLAUSIBLE_SRC, async: true }, { innerHTML: PLAUSIBLE_INIT }] : []),
      ],
    },
  },
});
