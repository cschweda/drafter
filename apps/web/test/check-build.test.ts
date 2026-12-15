import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DICTIONARIES } from '@drafter/spell';
import { describe, expect, test } from 'vitest';
import {
  checkBuild,
  FIXTURE_MARKERS,
  iconNamesIn,
  LICENCE_FILES,
  MARKDOWN_MARKERS,
  REQUIRED_FILES,
  testBuildProblem,
} from '../scripts/check-build.mjs';

async function site(files: Record<string, string>) {
  const dir = await mkdtemp(join(tmpdir(), 'drafter-build-'));
  await mkdir(join(dir, '_nuxt'));
  for (const [name, text] of Object.entries(files)) await writeFile(join(dir, '_nuxt', name), text);
  return dir;
}

describe('checking a build', () => {
  test('finds the fixture in a bundle that has it, and none in one that has not', async () => {
    const clean = await site({ 'a.js': 'console.log("Drafter")' });
    const leaky = await site({ 'a.js': 'x', 'b.js': `const label = "${FIXTURE_MARKERS[0]}"` });
    expect((await checkBuild(clean, { fixture: false, icons: [] })).problems).toEqual([]);
    expect((await checkBuild(leaky, { fixture: false, icons: [] })).problems.join('\n')).toMatch(
      /fixture.*b\.js/s,
    );
    // A test build must have it, or the browser tests would be testing nothing.
    expect((await checkBuild(clean, { fixture: true, icons: [] })).problems.join('\n')).toMatch(
      /fixture/,
    );
    expect((await checkBuild(leaky, { fixture: true, icons: [] })).problems).toEqual([]);
  });

  test('reads the icon names a source file uses', () => {
    expect(
      iconNamesIn('newIcon: \'i-lucide-file-plus\', other: "i-lucide-drama"; not i-mdi-home'),
    ).toEqual(['file-plus', 'drama']);
  });

  test('finds an icon the bundle lacks', async () => {
    const bundle = await site({
      'a.js': 'JSON.parse("{\\"file-plus\\":{\\"width\\":24,\\"body\\":\\"<path/>\\"}}")',
    });
    expect((await checkBuild(bundle, { fixture: false, icons: ['file-plus'] })).problems).toEqual(
      [],
    );
    expect(
      (await checkBuild(bundle, { fixture: false, icons: ['file-plus', 'drama'] })).problems.join(
        '\n',
      ),
    ).toMatch(/drama/);
  });

  test('finds a Heroicons name the tour draws that the bundle lacks, and ignores one in another set', async () => {
    const hero = await site({
      'a.js':
        'JSON.parse("{\\"prefix\\":\\"heroicons\\",\\"icons\\":{\\"play\\":{\\"width\\":24,\\"body\\":\\"<path/>\\"}}}")',
    });
    expect(
      (await checkBuild(hero, { fixture: false, icons: [], heroicons: ['play'] })).problems,
    ).toEqual([]);
    expect(
      (
        await checkBuild(hero, { fixture: false, icons: [], heroicons: ['play', 'check'] })
      ).problems.join('\n'),
    ).toMatch(/Heroicons .check/);
    // The same name in the Lucide set doesn't count.
    const lucide = await site({
      'a.js':
        'JSON.parse("{\\"prefix\\":\\"lucide\\",\\"icons\\":{\\"play\\":{\\"width\\":24,\\"body\\":\\"<path/>\\"}}}")',
    });
    expect(
      (await checkBuild(lucide, { fixture: false, icons: [], heroicons: ['play'] })).problems.join(
        '\n',
      ),
    ).toMatch(/Heroicons .play/);
  });
});

describe('checking the service worker’s precache', () => {
  const SW = (urls: string[], extra = '') =>
    `define(["./workbox-1"],function(e){e.precacheAndRoute([${urls
      .map((url) => `{url:"${url}",revision:null}`)
      .join(',')}]);${extra}});`;

  async function worker(files: Record<string, string>, urls: string[], extra = '') {
    const dir = await mkdtemp(join(tmpdir(), 'drafter-sw-'));
    await mkdir(join(dir, '_nuxt'));
    await mkdir(join(dir, 'fonts'));
    for (const [name, text] of Object.entries({
      ...files,
      'sw.js': SW(urls, extra),
      'workbox-1.js': 'x',
    })) {
      await mkdir(dirname(join(dir, name)), { recursive: true });
      await writeFile(join(dir, name), text);
    }
    return dir;
  }
  const check = async (dir: string) =>
    (await checkBuild(dir, { fixture: false, icons: [], precache: true })).problems.join('\n');

  const FILES = {
    '_nuxt/a.js': 'x',
    '_nuxt/layout.worker-1.js': 'x',
    '_nuxt/b.css': 'x',
    'fonts/Courier.ttf': 'x',
    'icon-192.png': 'x',
    'og-image.png': 'x',
    '404.html': 'x',
    'index.html': 'x',
  };
  const ALL = [
    '/',
    '_nuxt/a.js',
    '_nuxt/layout.worker-1.js',
    '_nuxt/b.css',
    'fonts/Courier.ttf',
    'icon-192.png',
  ];

  test('passes when every script, style, worker, font, and icon is cached, and the social image is not', async () => {
    expect(await check(await worker(FILES, ALL))).toBe('');
  });

  test('finds a worker chunk, a font, or the shell that the cache lacks', async () => {
    const lacking = await check(await worker(FILES, ['_nuxt/a.js', '_nuxt/b.css', 'icon-192.png']));
    expect(lacking).toMatch(/layout\.worker-1\.js/);
    expect(lacking).toMatch(/Courier\.ttf/);
    expect(lacking).toMatch(/shell/);
  });

  test('finds a file cached that the app does not need', async () => {
    expect(await check(await worker(FILES, [...ALL, 'og-image.png']))).toMatch(/og-image\.png/);
  });

  test('finds a file listed twice', async () => {
    expect(await check(await worker(FILES, [...ALL, '_nuxt/a.js']))).toMatch(
      /_nuxt\/a\.js more than once/,
    );
  });

  test('finds runtime caching, and a missing worker', async () => {
    expect(await check(await worker(FILES, ALL, 'e.registerRoute(/x/,new e.CacheFirst);'))).toMatch(
      /runtime caching/,
    );
    const none = await site({ 'a.js': 'x' });
    expect(await check(none)).toMatch(/sw\.js/);
  });

  // The dictionaries are fetched by the spellchecker's worker, so offline they must be precached.
  test('reports a dictionary missing from the precache', async () => {
    const files = {
      ...FILES,
      'dictionaries/en-US/index.aff': 'x',
      'dictionaries/en-US/index.dic': 'x',
    };
    expect(await check(await worker(files, [...ALL, 'dictionaries/en-US/index.aff']))).toBe(
      'The service worker does not cache dictionaries/en-US/index.dic, so it would be missing offline.',
    );
    expect(
      await check(
        await worker(files, [
          ...ALL,
          'dictionaries/en-US/index.aff',
          'dictionaries/en-US/index.dic',
        ]),
      ),
    ).toBe('');
  });

  // The Third-party licences page links each licence file, so offline they must be precached too;
  // any other text file is not the app's.
  test('reports a licence file missing from the precache, and ignores other text files', async () => {
    const files = {
      ...FILES,
      'licenses/nspell.txt': 'x',
      'fonts/inter-tight/OFL.txt': 'x',
      'robots.txt': 'x',
    };
    expect(await check(await worker(files, [...ALL, 'licenses/nspell.txt']))).toBe(
      'The service worker does not cache fonts/inter-tight/OFL.txt, so it would be missing offline.',
    );
    expect(
      await check(
        await worker(files, [...ALL, 'licenses/nspell.txt', 'fonts/inter-tight/OFL.txt']),
      ),
    ).toBe('');
    expect(LICENCE_FILES).toEqual([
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
    ]);
  });

  // The help pages are prerendered at /docs/<name>/index.html. The worker has no shell fallback for
  // /docs (nuxt.config.ts), so a page it didn't cache under the address used is a network error
  // offline: each must be cached with and without the trailing slash.
  describe('the help pages', () => {
    const PAGES = { ...FILES, 'docs/saving/index.html': 'x', 'docs/privacy/index.html': 'x' };
    const BOTH = ['docs/saving', 'docs/saving/', 'docs/privacy', 'docs/privacy/'];

    test('passes when each is cached with and without the trailing slash', async () => {
      expect(await check(await worker(PAGES, [...ALL, ...BOTH]))).toBe('');
    });

    test('finds a page cached under one address only, or not at all', async () => {
      const noSlash = await check(
        await worker(PAGES, [...ALL, 'docs/saving', 'docs/privacy', 'docs/privacy/']),
      );
      expect(noSlash).toMatch(/docs\/saving\//);
      expect(noSlash).not.toMatch(/docs\/privacy/);
      const bare = await check(
        await worker(PAGES, [...ALL, 'docs/saving/', 'docs/privacy', 'docs/privacy/']),
      );
      expect(bare).toMatch(/“docs\/saving”/);
      const none = await check(await worker(PAGES, ALL));
      expect(none).toMatch(/“docs\/saving”/);
      expect(none).toMatch(/“docs\/privacy\/”/);
    });
  });
});

// The spellchecker's files, which `scripts/sync-assets.mjs` copies in: a build without one would
// have no dictionary, or would ship a dictionary without the notice its licence requires.
describe('checking the files the build must have', () => {
  async function built(names: readonly string[]) {
    const dir = await site({ 'a.js': 'x' });
    for (const name of names) {
      await mkdir(dirname(join(dir, name)), { recursive: true });
      await writeFile(join(dir, name), 'x');
    }
    return dir;
  }
  const check = async (dir: string) =>
    (await checkBuild(dir, { fixture: false, icons: [], files: REQUIRED_FILES })).problems.join(
      '\n',
    );

  test('names both dictionaries and the four licence files', () => {
    for (const info of Object.values(DICTIONARIES)) {
      expect(REQUIRED_FILES).toContain(`${info.folder.slice(1)}index.aff`);
      expect(REQUIRED_FILES).toContain(`${info.folder.slice(1)}index.dic`);
      expect(REQUIRED_FILES).toContain(info.licenceFile.slice(1));
    }
    expect(REQUIRED_FILES).toContain('licenses/nspell.txt');
    expect(REQUIRED_FILES).toContain('licenses/is-buffer.txt');
    // Every typeface's licence, which the OFL asks to travel with the fonts: the Story Atlas's
    // Anton and Archivo too, since every Story Atlas carries them.
    expect(REQUIRED_FILES).toContain('fonts/courier-prime/OFL.txt');
    expect(REQUIRED_FILES).toContain('fonts/inter-tight/OFL.txt');
    expect(REQUIRED_FILES).toContain('fonts/anton/OFL.txt');
    expect(REQUIRED_FILES).toContain('fonts/archivo/OFL.txt');
    // Inter Tight's four styles, which a Markdown document's PDF fetches.
    for (const style of ['Regular', 'Italic', 'SemiBold', 'SemiBoldItalic']) {
      expect(REQUIRED_FILES).toContain(`fonts/inter-tight/InterTight-${style}.ttf`);
    }
    // Liberation Serif's four styles and licence, which a novel's manuscript PDF fetches.
    expect(REQUIRED_FILES).toContain('fonts/liberation-serif/OFL.txt');
    for (const style of ['Regular', 'Italic', 'Bold', 'BoldItalic']) {
      expect(REQUIRED_FILES).toContain(`fonts/liberation-serif/LiberationSerif-${style}.ttf`);
    }
    // The Story Atlas's four faces, which its export fetches and embeds.
    for (const face of [
      'Anton-Regular',
      'Archivo-Regular',
      'Archivo-SemiBold',
      'CourierPrime-Regular',
    ]) {
      expect(REQUIRED_FILES).toContain(`fonts/story-atlas/${face}.woff2`);
    }
    // The licences of the two packages inside Drafter for Claude, which the Licences page links.
    expect(REQUIRED_FILES).toContain('licenses/modelcontextprotocol-server.txt');
    expect(REQUIRED_FILES).toContain('licenses/zod.txt');
    // Definitions' reader's licence (definitions design §7.7).
    expect(REQUIRED_FILES).toContain('licenses/w1913.txt');
    // The Electric typewriter sound's recordings' licence.
    expect(REQUIRED_FILES).toContain('licenses/selectric-ii.txt');
    expect(REQUIRED_FILES).toHaveLength(29);
  });

  test('passes when every one is there', async () => {
    expect(await check(await built(REQUIRED_FILES))).toBe('');
  });

  test('reports a missing licence file', async () => {
    const problems = await check(
      await built(REQUIRED_FILES.filter((name) => name !== 'licenses/dictionary-en-gb.txt')),
    );
    expect(problems).toBe('The build has no licenses/dictionary-en-gb.txt.');
  });

  test('reports a missing dictionary file', async () => {
    const problems = await check(
      await built(REQUIRED_FILES.filter((name) => name !== 'dictionaries/en-US/index.dic')),
    );
    expect(problems).toBe('The build has no dictionaries/en-US/index.dic.');
  });

  test('reports a missing Inter Tight style, which a Markdown PDF needs', async () => {
    const problems = await check(
      await built(
        REQUIRED_FILES.filter((name) => name !== 'fonts/inter-tight/InterTight-SemiBold.ttf'),
      ),
    );
    expect(problems).toBe('The build has no fonts/inter-tight/InterTight-SemiBold.ttf.');
  });
});

// The desktop app's build (DRAFTER_DESKTOP=1) serves its files from the app itself: it has no
// service worker and no web app manifest, and a stray one would be served to a page that never
// registers it.
describe('checking the desktop build', () => {
  const check = async (dir: string) =>
    (await checkBuild(dir, { fixture: false, icons: [], desktop: true })).problems.join('\n');

  test('passes with no service worker and no manifest', async () => {
    expect(await check(await site({ 'a.js': 'x' }))).toBe('');
  });

  test('finds a service worker, its Workbox runtime, or a manifest', async () => {
    const dir = await site({ 'a.js': 'x' });
    await writeFile(join(dir, 'sw.js'), 'x');
    await writeFile(join(dir, 'workbox-1a2b.js'), 'x');
    await writeFile(join(dir, 'manifest.webmanifest'), '{}');
    const problems = await check(dir);
    expect(problems).toMatch(/sw\.js/);
    expect(problems).toMatch(/workbox-1a2b\.js/);
    expect(problems).toMatch(/manifest\.webmanifest/);
  });
});

// The app's shell names scripts for the browser to fetch early (`modulepreload` and `prefetch`).
// A Fountain script never needs the Markdown worker, mode, or parser, so the shell names none of
// them: a hint is a download all the same (Firefox fetches every prefetch).
describe('checking what the app’s shell fetches early', () => {
  async function shell(links: string[], files: Record<string, string>) {
    const dir = await site(files);
    const hints = links.map((href) => `<link rel="prefetch" as="script" href="/_nuxt/${href}">`);
    await writeFile(join(dir, 'index.html'), `<html><head>${hints.join('')}</head></html>`);
    return dir;
  }
  const check = async (dir: string) =>
    (await checkBuild(dir, { fixture: false, icons: [] })).problems.join('\n');

  test('passes when no hint names Markdown code', async () => {
    expect(await check(await shell(['a.js'], { 'a.js': 'x', 'b.js': MARKDOWN_MARKERS[0] }))).toBe(
      '',
    );
  });

  test('finds the Markdown worker, or a chunk with the Markdown mode or parser, named early', async () => {
    const problems = await check(
      await shell(['markdown.worker-AbC1.js', 'c.js', 'd.js'], {
        'markdown.worker-AbC1.js': 'x',
        'c.js': `let a = "${MARKDOWN_MARKERS[0]}"`,
        'd.js': `let b = "${MARKDOWN_MARKERS.at(-1)}"`,
      }),
    );
    expect(problems).toMatch(/markdown\.worker-AbC1\.js/);
    expect(problems).toMatch(/c\.js/);
    expect(problems).toMatch(/d\.js/);
  });
});

describe('a test build', () => {
  test('is refused with anything that marks a build the public gets', () => {
    expect(testBuildProblem({})).toBeNull();
    expect(
      testBuildProblem({ DRAFTER_ANALYTICS: 'plausible', DRAFTER_REPORTS: 'email' }),
    ).toBeNull();
    // The browser tests' own build: the test module, and Netlify's headers, and nothing else.
    expect(testBuildProblem({ DRAFTER_TEST_MODULES: '1', NETLIFY: 'true' })).toBeNull();
    for (const mark of [
      { DRAFTER_ANALYTICS: 'plausible' },
      { DRAFTER_REPORTS: 'email' },
      { CONTEXT: 'production' },
      { GITHUB_REF: 'refs/tags/v0.28.0' },
    ]) {
      expect(
        testBuildProblem({ DRAFTER_TEST_MODULES: '1', ...mark }),
        JSON.stringify(mark),
      ).toMatch(/test build/);
    }
  });
});
