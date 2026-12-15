// Checks the generated site after a build, so a mistake in the build fails it rather than shipping:
// - the test module (the fixture) and the history and cast probes are in a build made with
//   DRAFTER_TEST_MODULES=1 and in no other;
// - every icon the app's own `.ts` files name is in the icon bundle (the bundle is made from a
//   scan, and a file the scan doesn't read leaves its icon blank, with nothing at runtime to say so);
// - the service worker precaches every script, style, worker, font, icon, and spelling dictionary
//   the build made (so the app, a Markdown document, a PDF export, and spellcheck all work offline),
//   and the licence files the Third-party licences page links (so its links work offline too),
//   caches nothing else, and has no runtime caching (Phase 1 design §11);
// - the spellchecker's dictionaries and the licence files that go with them are in the build;
// - a build for the desktop app (DRAFTER_DESKTOP=1) has no service worker and no manifest at all;
// - the app's shell names no Markdown code for the browser to fetch early, since a Fountain script
//   never needs it (a test probe imported from a plugin once put the editor's chunk, and with it
//   the Markdown worker, among the shell's prefetch hints).
// Run as `node scripts/check-build.mjs .output/public`.
import { access, readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFINITIONS_PUBLIC, isTheFile } from './definitions.mjs';
import { TOUR_ICONS } from './tour-icons.mjs';

/** Text that is in a test build alone: the fixture's toolbar button and its command, and the history and cast probes (`app/history/probe.ts`, `app/cast/probe.ts`). */
export const FIXTURE_MARKERS = [
  'Count scenes',
  'Fixture: add a note',
  'drafterHistoryProbe',
  'drafterCastProbe',
];

/**
 * The names of the `i-lucide-*` icons in `source`, without the prefix.
 * @param {string} source
 * @returns {string[]}
 */
export function iconNamesIn(source) {
  return [...source.matchAll(/\bi-lucide-([a-z0-9-]+)/g)].map((match) => match[1]);
}

/**
 * Text that is in the Markdown mode (`ATXHeading`, `KeyframeList`) or the Markdown parser
 * (`codeFenced`, `htmlFlow`) alone; e2e/markdown.spec.ts looks for the same words in what a page loads.
 */
export const MARKDOWN_MARKERS = ['ATXHeading', 'KeyframeList', 'codeFenced', 'htmlFlow'];

/** Files in the site the service worker leaves out: the social image, and the hosting fallbacks. */
export const NOT_PRECACHED = ['og-image.png', '200.html', '404.html'];

/** What the worker caches by extension: the files the app runs on. */
const PRECACHED = /\.(?:js|css|woff2|ttf|png|svg|ico|webmanifest|aff|dic)$/;

/**
 * Files every build must have, copied in by `scripts/sync-assets.mjs`: each bundled dictionary
 * (`DICTIONARIES` in `packages/spell/src/dictionaries.ts`) and the licence of each package the
 * spellchecker uses, which the dictionaries' notice requires be shipped with them; every font's
 * licence; Inter Tight's four styles, which a Markdown document's PDF fetches; and Liberation
 * Serif's four, which a novel's manuscript PDF fetches.
 */
export const REQUIRED_FILES = [
  'dictionaries/en-US/index.aff',
  'dictionaries/en-US/index.dic',
  'dictionaries/en-GB/index.aff',
  'dictionaries/en-GB/index.dic',
  'licenses/nspell.txt',
  'licenses/is-buffer.txt',
  'licenses/dictionary-en.txt',
  'licenses/dictionary-en-gb.txt',
  'licenses/modelcontextprotocol-server.txt',
  'licenses/zod.txt',
  'licenses/w1913.txt',
  'licenses/selectric-ii.txt',
  'fonts/courier-prime/OFL.txt',
  'fonts/inter-tight/OFL.txt',
  'fonts/anton/OFL.txt',
  'fonts/archivo/OFL.txt',
  'fonts/liberation-serif/OFL.txt',
  'fonts/inter-tight/InterTight-Regular.ttf',
  'fonts/inter-tight/InterTight-Italic.ttf',
  'fonts/inter-tight/InterTight-SemiBold.ttf',
  'fonts/inter-tight/InterTight-SemiBoldItalic.ttf',
  'fonts/liberation-serif/LiberationSerif-Regular.ttf',
  'fonts/liberation-serif/LiberationSerif-Italic.ttf',
  'fonts/liberation-serif/LiberationSerif-Bold.ttf',
  'fonts/liberation-serif/LiberationSerif-BoldItalic.ttf',
  'fonts/story-atlas/Anton-Regular.woff2',
  'fonts/story-atlas/Archivo-Regular.woff2',
  'fonts/story-atlas/Archivo-SemiBold.woff2',
  'fonts/story-atlas/CourierPrime-Regular.woff2',
];

/**
 * The licence files the Third-party licences page links (the `.txt`s of REQUIRED_FILES): precached,
 * so the page's links work offline. Any other text file is not the app's.
 */
export const LICENCE_FILES = REQUIRED_FILES.filter((name) => name.endsWith('.txt'));

/**
 * Definitions' dictionary (definitions design §7.2): a web build must have it, exactly the pinned
 * file, and must not precache it (its extension is no precached one); a desktop build must not
 * have it, since the desktop app downloads it from GitHub.
 * @param {string} siteDir
 * @param {boolean} desktop
 * @returns {Promise<string[]>}
 */
async function definitionsProblems(siteDir, desktop) {
  const path = join(siteDir, DEFINITIONS_PUBLIC);
  let bytes = null;
  try {
    bytes = await readFile(path);
  } catch {
    bytes = null;
  }
  if (desktop) {
    return bytes
      ? [`The desktop build has ${DEFINITIONS_PUBLIC}, which it downloads instead.`]
      : [];
  }
  if (!bytes)
    return [`The build has no ${DEFINITIONS_PUBLIC}, so Definitions couldn’t be downloaded.`];
  if (!isTheFile(bytes))
    return [`${DEFINITIONS_PUBLIC} isn’t the pinned file (app/definitions/source.json).`];
  if (PRECACHED.test(DEFINITIONS_PUBLIC)) return [`${DEFINITIONS_PUBLIC} would be precached.`];
  return [];
}

/**
 * What is wrong with the service worker's precache, if anything.
 * @param {string} siteDir
 * @returns {Promise<string[]>}
 */
async function precacheProblems(siteDir) {
  let worker;
  try {
    worker = await readFile(join(siteDir, 'sw.js'), 'utf8');
  } catch {
    return ['The build has no sw.js, so the app would not work offline.'];
  }
  const problems = [];
  const listed = [...worker.matchAll(/\burl:"([^"]+)"/g)].map((match) => match[1]);
  const cached = new Set(listed);
  for (const name of cached) {
    if (listed.filter((url) => url === name).length > 1) {
      problems.push(`The service worker lists ${name} more than once.`);
    }
  }
  const files = (await filesUnder(siteDir, /./))
    .map((path) => relative(siteDir, path).split(sep).join('/'))
    .filter((name) => PRECACHED.test(name) || LICENCE_FILES.includes(name))
    .filter((name) => name !== 'sw.js' && !/^workbox-[^/]*\.js$/.test(name));
  for (const name of files) {
    if (NOT_PRECACHED.includes(name)) {
      if (cached.has(name))
        problems.push(`The service worker caches ${name}, which the app does not need.`);
    } else if (!cached.has(name)) {
      problems.push(`The service worker does not cache ${name}, so it would be missing offline.`);
    }
  }
  if (!cached.has('/')) problems.push('The service worker does not cache the app’s shell (/).');
  // The prerendered pages (the help pages, `docs/<name>/index.html`) are not the app, and the
  // worker's page fallback leaves `/docs` alone, so each must be cached under the address a
  // reader or a link uses: with and without the trailing slash.
  for (const page of await pagesUnder(siteDir)) {
    for (const address of [page, `${page}/`]) {
      if (!cached.has(address)) {
        problems.push(
          `The service worker does not cache “${address}”, so that page would be missing offline.`,
        );
      }
    }
  }
  for (const name of NOT_PRECACHED) {
    if (!files.includes(name) && cached.has(name)) {
      problems.push(`The service worker caches ${name}, which the app does not need.`);
    }
  }
  if (/\.(?:CacheFirst|StaleWhileRevalidate|NetworkFirst|CacheOnly)\b/.test(worker)) {
    problems.push(
      'The service worker has runtime caching: it should cache only what it precaches.',
    );
  }
  return problems;
}

/**
 * The scripts the app's shell (`index.html`) tells the browser to fetch early that are Markdown
 * code: the Markdown worker, or a chunk with the Markdown mode or parser in it.
 * @param {string} siteDir
 * @returns {Promise<string[]>}
 */
async function shellProblems(siteDir) {
  let shell;
  try {
    shell = await readFile(join(siteDir, 'index.html'), 'utf8');
  } catch {
    return [];
  }
  const problems = [];
  for (const [tag] of shell.matchAll(/<link\b[^>]*>/g)) {
    if (!/\brel="(?:modulepreload|prefetch|preload)"/.test(tag)) continue;
    const href = /\bhref="\/([^"]+\.js)"/.exec(tag)?.[1];
    if (!href) continue;
    let text = '';
    try {
      text = await readFile(join(siteDir, href), 'utf8');
    } catch {}
    if (
      /(?:^|\/)markdown\.worker-[^/]*\.js$/.test(href) ||
      MARKDOWN_MARKERS.some((m) => text.includes(m))
    ) {
      problems.push(
        `The app’s shell fetches ${href} early, which is Markdown code a Fountain script never needs.`,
      );
    }
  }
  return problems;
}

/**
 * What is wrong with a build for the desktop app (`DRAFTER_DESKTOP=1`), if anything: it must have no
 * service worker, no Workbox runtime, and no web app manifest, since the desktop app serves the
 * files from inside itself and never registers a worker.
 * @param {string} siteDir
 * @returns {Promise<string[]>}
 */
async function desktopProblems(siteDir) {
  const found = await filesUnder(siteDir, /^(?:sw\.js|workbox-[^/]*\.js|manifest\.webmanifest)$/);
  return found.map(
    (path) =>
      `The desktop build has ${relative(siteDir, path).split(sep).join('/')}, which it must not (no service worker or manifest on the desktop).`,
  );
}

/**
 * The prerendered pages other than the app's shell: `docs/saving` for `docs/saving/index.html`.
 * @param {string} siteDir
 * @returns {Promise<string[]>}
 */
async function pagesUnder(siteDir) {
  const found = await filesUnder(siteDir, /^index\.html$/);
  return found
    .map((path) => relative(siteDir, path).split(sep).join('/'))
    .filter((name) => name !== 'index.html')
    .map((name) => name.slice(0, -'/index.html'.length))
    .sort();
}

/**
 * @param {string} dir
 * @param {RegExp} pattern
 * @returns {Promise<string[]>}
 */
async function filesUnder(dir, pattern) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await filesUnder(path, pattern)));
    else if (pattern.test(entry.name)) found.push(path);
  }
  return found;
}

/**
 * @param {string} siteDir the generated site (`.output/public`)
 * @param {{ fixture: boolean, icons: string[], heroicons?: string[], precache?: boolean, desktop?: boolean, definitions?: boolean, files?: readonly string[] }} expected whether the build is a
 *   test build, the icon names (without `i-lucide-`) its bundle must have, and the Heroicons
 *   (without `heroicons:`) the guided tour draws, which the bundle must have in its Heroicons set;
 *   `precache` checks the service worker's precache, `desktop` checks a desktop build has none,
 *   and `files` are paths (relative to `siteDir`) the build must have
 * @returns {Promise<{ problems: string[] }>}
 */
export async function checkBuild(siteDir, expected) {
  const problems = [];
  const scripts = await filesUnder(siteDir, /\.(?:js|mjs|html)$/);
  const texts = await Promise.all(
    scripts.map(async (path) => [path, await readFile(path, 'utf8')]),
  );

  const leaks = texts.filter(([, text]) => FIXTURE_MARKERS.some((marker) => text.includes(marker)));
  if (expected.fixture && leaks.length === 0) {
    problems.push('This is a test build (DRAFTER_TEST_MODULES=1) but the fixture is not in it.');
  }
  if (!expected.fixture && leaks.length > 0) {
    problems.push(
      `The test fixture is in a build made without DRAFTER_TEST_MODULES=1: ${leaks.map(([path]) => path).join(', ')}`,
    );
  }

  // The bundle is JSON in a string: `"file-plus":{"width":24,...` with its quotes escaped or not.
  for (const name of expected.icons) {
    const entry = new RegExp(`\\\\*"${name}\\\\*"\\s*:\\s*\\{[^}]*?\\\\*"body\\\\*"`);
    if (!texts.some(([, text]) => entry.test(text))) {
      problems.push(`The icon bundle has no “${name}” (i-lucide-${name}), which the app names.`);
    }
  }

  // The guided tour's Heroicons are named in the module's files, which the scan doesn't read
  // (scripts/tour-icons.mjs lists them): a name must be in a bundle that is the Heroicons set.
  for (const name of expected.heroicons ?? []) {
    const entry = new RegExp(`\\\\*"${name}\\\\*"\\s*:\\s*\\{[^}]*?\\\\*"body\\\\*"`);
    const set = /\\*"prefix\\*"\s*:\s*\\*"heroicons\\*"/;
    if (!texts.some(([, text]) => set.test(text) && entry.test(text))) {
      problems.push(`The icon bundle has no Heroicons “${name}”, which the guided tour draws.`);
    }
  }

  for (const name of expected.files ?? []) {
    try {
      await access(join(siteDir, name));
    } catch {
      problems.push(`The build has no ${name}.`);
    }
  }

  problems.push(...(await shellProblems(siteDir)));
  if (expected.precache) problems.push(...(await precacheProblems(siteDir)));
  if (expected.desktop) problems.push(...(await desktopProblems(siteDir)));
  if (expected.definitions) {
    problems.push(...(await definitionsProblems(siteDir, !!expected.desktop)));
  }
  return { problems };
}

/**
 * The icons the `.ts` files under `appDir` name.
 * @param {string} appDir
 * @returns {Promise<string[]>}
 */
export async function iconsNamedInTs(appDir) {
  const names = new Set();
  for (const path of await filesUnder(appDir, /\.ts$/)) {
    for (const name of iconNamesIn(await readFile(path, 'utf8'))) names.add(name);
  }
  return [...names].sort();
}

/**
 * Why this build must not be made with the test module in it, or null. A test build
 * (`DRAFTER_TEST_MODULES=1`) is checked against its own flag, so the flag left set in a release
 * shell would pass every other check here; it is refused with anything that marks a build the
 * public gets: the site's analytics or its reports, or a release tag (red/blue audit of 23
 * November 2026, S7).
 * @param {Record<string, string | undefined>} env
 */
export function testBuildProblem(env) {
  if (env.DRAFTER_TEST_MODULES !== '1') return null;
  const marks = [
    env.DRAFTER_ANALYTICS ? 'DRAFTER_ANALYTICS' : null,
    env.DRAFTER_REPORTS ? 'DRAFTER_REPORTS' : null,
    env.CONTEXT === 'production' ? 'Netlify’s production context' : null,
    (env.GITHUB_REF ?? '').startsWith('refs/tags/') ? 'a release tag' : null,
  ].filter(Boolean);
  if (marks.length === 0) return null;
  return `This is a test build (DRAFTER_TEST_MODULES=1), made with ${marks.join(' and ')}: a build the public gets must not hold the test module.`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const siteDir = process.argv[2] ?? '.output/public';
  const appDir = fileURLToPath(new URL('../app', import.meta.url));
  const { problems } = await checkBuild(siteDir, {
    fixture: process.env.DRAFTER_TEST_MODULES === '1',
    icons: await iconsNamedInTs(appDir),
    heroicons: TOUR_ICONS.map((name) => name.replace(/^heroicons:/, '')),
    // The desktop app's build (DRAFTER_DESKTOP=1) has no service worker to check, and must not.
    precache: process.env.DRAFTER_DESKTOP !== '1',
    desktop: process.env.DRAFTER_DESKTOP === '1',
    // Definitions' dictionary: in a web build, the pinned file; in a desktop build, none.
    definitions: true,
    files: REQUIRED_FILES,
  });
  const test = testBuildProblem(process.env);
  if (test) problems.push(test);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exit(1);
  console.log('The build checks out.');
}
