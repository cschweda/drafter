import { readFileSync } from 'node:fs';
import { expect, type Page, test } from './fixtures';
import { failStorageWrites } from './modules';

// Help: About Drafter, the sample scripts, and Check for updates (decided 2026-10-29). The
// accessibility of these dialogs is left to the final accessibility pass.

const VERSION = (
  JSON.parse(readFileSync(new URL('../../desktop/package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version;

const editor = (page: Page) => page.locator('.cm-content');
// Help is its own menu in the top bar (fresh-look Task 3b).
const helpButton = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Help' });
const helpMenu = (page: Page) => page.getByRole('menu', { name: 'Help' });
const aboutButton = (page: Page) =>
  page.getByRole('banner').getByRole('button', { name: 'About', exact: true });
const aboutMenu = (page: Page) => page.getByRole('menu', { name: 'About' });

/** Opens About (2026-11-09): its own button, or on a phone More actions' About submenu. */
async function openAbout(page: Page) {
  if (await aboutButton(page).isVisible()) await aboutButton(page).click();
  else {
    await page.getByRole('banner').getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'About', exact: true }).click();
  }
  await expect(aboutMenu(page)).toBeVisible();
}
const item = (page: Page, name: RegExp) => page.getByRole('menuitem', { name });
const palette = (page: Page) => page.getByRole('dialog', { name: 'Command palette' });
const about = (page: Page) => page.getByRole('dialog', { name: 'Drafter', exact: true });
const checkDialog = (page: Page) => page.getByRole('dialog', { name: 'Check for updates' });
const text = (page: Page) => editor(page).evaluate((el) => el.textContent ?? '');

async function start(page: Page) {
  await page.goto('/');
  // The sample's first scene: a phone opens there, and the title page may be past the lines drawn.
  await expect(editor(page)).toContainText('INT. KITCHEN - NIGHT');
}

async function runCommand(page: Page, title: string) {
  await page.keyboard.press('ControlOrMeta+k');
  await expect(palette(page)).toBeVisible();
  await page.keyboard.type(title);
  await palette(page).getByRole('option', { name: title }).first().click();
}

interface Row {
  id: string;
  title: string;
  source: string;
  sample?: string;
  sampleScript?: string;
  starter?: string;
  templateId?: string;
}

function stored(page: Page): Promise<Row[]> {
  return page.evaluate(
    () =>
      new Promise<Row[]>((resolve) => {
        const open = indexedDB.open('drafter');
        open.onerror = () => resolve([]);
        open.onsuccess = () => {
          const db = open.result;
          const request = db.transaction('projects').objectStore('projects').getAll();
          request.onsuccess = () => {
            db.close();
            resolve(request.result as Row[]);
          };
          request.onerror = () => {
            db.close();
            resolve([]);
          };
        };
      }),
  );
}

test.describe('About Drafter', () => {
  test('shows the version, the app, and the links, which open in a new tab', async ({ page }) => {
    await start(page);
    await openAbout(page);
    await item(page, /^About Drafter/).click();
    const dialog = about(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-about-version]')).toHaveText(`v${VERSION}`);
    await expect(dialog).toContainText('The web app (drafter.dev)');
    await expect(dialog).toContainText('MIT License');
    const repo = dialog.getByRole('link', { name: 'Source code on GitHub' });
    await expect(repo).toHaveAttribute('href', 'https://github.com/cschweda/drafter');
    await expect(repo).toHaveAttribute('target', '_blank');
    await expect(repo).toHaveAttribute('rel', /noopener/);
    for (const [name, href] of [
      ['Releases', 'https://github.com/cschweda/drafter/releases'],
      ['Changelog', 'https://github.com/cschweda/drafter/blob/main/CHANGELOG.md'],
      ['drafter.dev', 'https://drafter.dev/'],
    ]) {
      const link = dialog.getByRole('link', { name, exact: true });
      await expect(link).toHaveAttribute('href', href as string);
      await expect(link).toHaveAttribute('target', '_blank');
    }
    // The name is marked as a trademark at its first use, and About says whose it is, and who made
    // Drafter, with links that open in a new tab and send no referrer.
    await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('Drafter™');
    await expect(dialog.locator('[data-about-trademark]')).toHaveText(
      'Drafter™ and the Drafter logo are trademarks of Christopher Schweda.',
    );
    const credit = dialog.locator('[data-made-by]');
    await expect(credit).toHaveText(
      'Made by Christopher Schweda (cschweda) · Metaincognita Workshop',
    );
    for (const [name, href] of [
      ['cschweda', 'https://github.com/cschweda'],
      ['Metaincognita Workshop', 'https://metaincognita.com'],
    ]) {
      const link = credit.getByRole('link', { name, exact: true });
      await expect(link).toHaveAttribute('href', href as string);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    await expect(dialog.getByRole('link', { name: 'Keyboard shortcuts' })).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'Technical details' })).toHaveAttribute(
      'href',
      '/docs/technical/',
    );
    await expect(dialog.getByRole('link', { name: 'What is Drafter?' })).toHaveAttribute(
      'href',
      '/docs/what-is-drafter/',
    );
    await expect(dialog.getByRole('link', { name: 'What’s new' })).toHaveAttribute(
      'href',
      '/docs/whats-new/',
    );
    // Escape closes it, as every dialog's does.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('copies the technical details for a bug report, and says so', async ({
    page,
    context,
    browserName,
  }) => {
    if (browserName === 'chromium') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    }
    await start(page);
    await runCommand(page, 'About Drafter');
    const dialog = about(page);
    await dialog.getByRole('button', { name: 'Copy technical details' }).click();
    await expect(dialog.locator('[data-about-copied]')).toHaveText('Copied the technical details.');
    if (browserName === 'chromium') {
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toContain(`Drafter v${VERSION}`);
      expect(copied).toContain('App: web app (drafter.dev)');
      expect(copied).toMatch(/Browser: \w+/);
      expect(copied).toContain('Address: this computer (localhost)');
      expect(copied).toMatch(/Screen: \d+×\d+ \(window \d+×\d+/);
      expect(copied).toContain('Document: US Screenplay (Feature)');
      expect(copied).toContain('Writing mode: Fountain');
      // The address in words: never the host or its port.
      expect(copied).not.toContain(new URL(page.url()).host);
    }
  });

  test('Help → Copy technical details copies them, and the toast says so', async ({
    page,
    context,
    browserName,
  }) => {
    if (browserName === 'chromium') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    }
    await start(page);
    await runCommand(page, 'Copy technical details');
    await expect(page.locator('.toast [role="status"]')).toContainText(
      browserName === 'chromium' ? 'Copied the technical details.' : /technical details/,
    );
    if (browserName === 'chromium') {
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toContain(`Drafter v${VERSION}`);
      expect(copied).toContain('Spellcheck: ');
      // Nothing of the script.
      expect(copied).not.toContain('KITCHEN');
    }
  });
});

test.describe('Technical details', () => {
  test('About → Technical details opens the page in a new tab', async ({ page }) => {
    await start(page);
    await openAbout(page);
    const opened = page.context().waitForEvent('page');
    await item(page, /^Technical details/).click();
    const tab = await opened;
    await expect(tab).toHaveURL(/\/docs\/technical\/?$/);
    await expect(tab.getByRole('heading', { level: 1 })).toHaveText('Technical details');
    await expect(tab.locator('main figure')).toHaveCount(5);
    await tab.close();
    // The editor is as it was: the page is never on the writing screen.
    // The sample's first scene: on a phone, which opens on Write at that scene (Task 9), the
    // title page's lines may be past the lines the editor draws.
    await expect(editor(page)).toContainText('INT. KITCHEN - NIGHT');
    await expect(page.locator('figure[data-diagram]')).toHaveCount(0);
  });
});

test.describe('the sample scripts', () => {
  for (const [name, expected] of [
    ['Screenplay', 'Sample: Screenplay'],
    ['Stage play', 'Sample: Stage play'],
    ['Markdown', 'Sample: Markdown'],
  ] as const) {
    test(`Sample script: ${name} opens as a new script, leaving the one that was open`, async ({
      page,
    }) => {
      await start(page);
      await runCommand(page, 'New screenplay');
      await expect.poll(() => text(page)).toContain('Title: Untitled Screenplay');
      await editor(page).click();
      await page.keyboard.press('ControlOrMeta+End');
      await page.keyboard.type('\nMY OWN LINE.\n');
      await expect
        .poll(async () => (await stored(page)).some((r) => r.source.includes('MY OWN LINE.')))
        .toBe(true);
      const before = (await stored(page)).length;

      await runCommand(page, `Sample script: ${name}`);
      await expect.poll(() => text(page)).toContain(expected);
      const rows = await stored(page);
      expect(rows).toHaveLength(before + 1);
      const made = rows.find((r) => r.title === expected);
      expect(made?.sample).toBeUndefined();
      expect(made?.sampleScript).toBeTruthy();
      // The writer's script is as it was.
      expect(rows.some((r) => r.source.includes('MY OWN LINE.'))).toBe(true);
      // Opened unchanged: the title has no unsaved mark.
      await expect(page).toHaveTitle(`${expected} — Drafter`);
    });
  }

  test('are in the Help menu, in a submenu', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'a submenu is opened by pointer or keys here');
    await start(page);
    await helpButton(page).click();
    await item(page, /^Sample scripts/).hover();
    await item(page, /^Stage play$/).click();
    await expect.poll(() => text(page)).toContain('Sample: Stage play');
  });
});

test.describe('the guided starters', () => {
  /** The whole text, from CodeMirror's state: the editor draws only the lines near the view. */
  const wholeText = (page: Page) =>
    page.evaluate(() => {
      type Linked = { view?: { state: { doc: { toString(): string } } } };
      const content = document.querySelector('.cm-content') as
        | (Element & { cmTile?: Linked; cmView?: Linked })
        | null;
      return (content?.cmTile ?? content?.cmView)?.view?.state.doc.toString() ?? '';
    });

  /** The cursor's offset, from CodeMirror's own link on its content element (as `modules.ts` reads the text). */
  const cursorAt = (page: Page) =>
    page.evaluate(() => {
      type Linked = { view?: { state: { selection: { main: { head: number } } } } };
      const content = document.querySelector('.cm-content') as
        | (Element & { cmTile?: Linked; cmView?: Linked })
        | null;
      return (content?.cmTile ?? content?.cmView)?.view?.state.selection.main.head ?? null;
    });

  test('Help → Sample scripts → Guided first screenplay opens it at the top, unchanged, as a new script', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'a submenu is opened by pointer or keys here');
    await start(page);
    const before = (await stored(page)).length;
    await helpButton(page).click();
    await item(page, /^Sample scripts/).hover();
    await item(page, /^Guided first screenplay$/).click();
    await expect.poll(() => text(page)).toContain('Title: Your Title Here');
    await expect.poll(() => wholeText(page)).toContain('INT. YOUR FIRST LOCATION - DAY');
    // At the top, on the title page, where the lesson starts.
    await expect.poll(() => cursorAt(page)).toBe(0);
    const rows = await stored(page);
    expect(rows).toHaveLength(before + 1);
    const made = rows.find((r) => r.starter === 'screenplay');
    expect(made?.title).toBe('Your Title Here');
    expect(made?.sample).toBeUndefined();
    expect(made?.sampleScript).toBeUndefined();
    // Opened unchanged: the title has no unsaved mark, and the Scripts menu lists it.
    await expect(page).toHaveTitle('Your Title Here — Drafter');
    await page.getByRole('button', { name: 'File', exact: true }).click();
    const scripts = page.getByRole('group', { name: 'Scripts', exact: true });
    await expect(scripts).toContainText('Your Title Here');
  });

  test('New guided stage play from the File menu opens the play with the stage-play template', async ({
    page,
  }) => {
    await start(page);
    await page.getByRole('button', { name: 'File', exact: true }).click();
    await page
      .getByRole('group', { name: 'Scripts', exact: true })
      .getByRole('button', { name: 'New guided stage play' })
      .click();
    await expect.poll(() => wholeText(page)).toContain('> CHARACTERS <');
    await expect.poll(() => cursorAt(page)).toBe(0);
    const made = (await stored(page)).find((r) => r.starter === 'stage-play');
    expect(made?.templateId).toBe('stage-play-standard');
    await expect(page).toHaveTitle('Your Title Here — Drafter');
  });

  test('the screenplay starter opens with no problems', async ({ page }) => {
    await start(page);
    await runCommand(page, 'New guided screenplay');
    await expect.poll(() => wholeText(page)).toContain('INT. YOUR FIRST LOCATION - DAY');
    await runCommand(page, 'Show Problems');
    const problems = page
      .locator('[data-pane]')
      .last()
      .getByRole('tab', { name: /^Problems/ });
    await expect(problems).toHaveText(/^Problems\s*$/);
    await expect(page.locator('[data-tour="status"]')).toContainText('No problems');
  });
});

/**
 * Replaces the service worker container before the page's scripts run: `register` fails (as the
 * blocked worker of these tests does), and `getRegistration` gives a registration whose `update`
 * finds `found` (nothing, or a worker that installs and waits).
 */
async function fakeWorker(page: Page, found: 'nothing' | 'waiting' | 'none') {
  await page.addInitScript((kind) => {
    let waiting: unknown = null;
    const registration = {
      installing: null,
      get waiting() {
        return waiting;
      },
      async update() {
        (window as unknown as { updates: number }).updates =
          ((window as unknown as { updates?: number }).updates ?? 0) + 1;
        if (kind === 'waiting') waiting = { state: 'installed' };
      },
      addEventListener() {},
      removeEventListener() {},
    };
    const container = {
      controller: null,
      register: () => Promise.reject(new Error('No worker in this test.')),
      getRegistration: async () => (kind === 'none' ? undefined : registration),
      addEventListener() {},
      removeEventListener() {},
    };
    Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true });
  }, found);
}

test.describe('Check for updates', () => {
  test('says this is the latest version when there is no new build', async ({ page }) => {
    await fakeWorker(page, 'nothing');
    await start(page);
    await runCommand(page, 'Check for updates…');
    const dialog = checkDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('status')).toHaveText(
      `You’re on the latest version (v${VERSION}).`,
    );
    expect(await page.evaluate(() => (window as unknown as { updates: number }).updates)).toBe(1);
    await expect(dialog.getByRole('button', { name: 'Reload' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-update]')).toHaveCount(0);
  });

  test('offers Reload when a new build is waiting, which asks first when unsaved changes aren’t autosaved', async ({
    page,
  }) => {
    await fakeWorker(page, 'waiting');
    await start(page);
    await runCommand(page, 'New screenplay');
    // The question comes only when autosave isn't working (2026-11-09), so its writes fail here.
    await failStorageWrites(page);
    await editor(page).click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.type('\nUNSAVED LINE.\n');
    await expect(page.getByRole('button', { name: 'Autosave: off' })).toBeVisible();
    await runCommand(page, 'Check for updates…');
    const dialog = checkDialog(page);
    await expect(dialog.getByRole('status')).toHaveText(
      'A new version of Drafter is ready. Reload to use it.',
    );
    const reload = dialog.getByRole('button', { name: 'Reload' });
    await expect(reload).toBeFocused();
    await reload.click();
    await expect(dialog).toBeHidden();
    // The offer's own question: nothing reloads with changes that aren't in a file.
    const toast = page.locator('[data-update]');
    await expect(toast).toContainText('Autosave isn’t working in this browser right now');
    await expect(toast.getByRole('button', { name: 'Save first' })).toBeFocused();
    await toast.getByRole('button', { name: 'Cancel' }).click();
    await expect(toast.getByRole('button', { name: 'Reload' })).toBeVisible();
    await expect.poll(() => text(page)).toContain('UNSAVED LINE.');
  });

  test('says so when there is no service worker', async ({ page }) => {
    await fakeWorker(page, 'none');
    await start(page);
    await openAbout(page);
    await item(page, /^Check for updates…/).click();
    await expect(checkDialog(page).getByRole('status')).toHaveText(
      /^This copy of Drafter has no service worker/,
    );
  });
});

test.describe('Check for updates in About', () => {
  test('sits by the version, and says inline that this is the latest, keeping focus', async ({
    page,
  }) => {
    await fakeWorker(page, 'nothing');
    await start(page);
    await runCommand(page, 'About Drafter');
    const dialog = about(page);
    const button = dialog.getByRole('button', { name: 'Check for updates…' });
    await expect(button).toBeVisible();
    // Beside the version line: on the same row.
    const version = await dialog.locator('[data-about-version]').boundingBox();
    const at = await button.boundingBox();
    expect(
      Math.abs(
        (at?.y ?? 0) + (at?.height ?? 0) / 2 - ((version?.y ?? 0) + (version?.height ?? 0) / 2),
      ),
    ).toBeLessThan(12);
    const said = dialog.locator('[data-about-update]');
    await expect(said).toHaveAttribute('role', 'status');
    await expect(said).toHaveText('');
    // From the keyboard (Safari doesn't focus a clicked button), so focus can be followed.
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(said).toHaveText(`You’re on the latest version (v${VERSION}).`);
    expect(await page.evaluate(() => (window as unknown as { updates: number }).updates)).toBe(1);
    // Focus stays in About, on the button; no other dialog opened.
    await expect(button).toBeFocused();
    await expect(checkDialog(page)).toBeHidden();
    await expect(dialog.getByRole('button', { name: 'Reload' })).toHaveCount(0);
    // Closed and opened again, it says nothing until asked.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await runCommand(page, 'About Drafter');
    await expect(about(page).locator('[data-about-update]')).toHaveText('');
  });

  test('offers the update it found, which is the offer’s own Reload', async ({ page }) => {
    await fakeWorker(page, 'waiting');
    await start(page);
    await runCommand(page, 'About Drafter');
    const dialog = about(page);
    await dialog.getByRole('button', { name: 'Check for updates…' }).click();
    await expect(dialog.locator('[data-about-update]')).toHaveText(
      'A new version of Drafter is ready. Reload to use it.',
    );
    const reload = dialog.getByRole('button', { name: 'Reload' });
    await expect(reload).toBeVisible();
    // A sample has no changes to lose: Reload closes About, and the offer is up.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-update]')).toContainText('Reload');
  });

  test('says so when there is no service worker', async ({ page }) => {
    await fakeWorker(page, 'none');
    await start(page);
    await runCommand(page, 'About Drafter');
    const dialog = about(page);
    await dialog.getByRole('button', { name: 'Check for updates…' }).click();
    await expect(dialog.locator('[data-about-update]')).toHaveText(
      /^This copy of Drafter has no service worker/,
    );
  });
});

test.describe('What is Drafter? and What’s new', () => {
  for (const [name, path, title] of [
    [/^What is Drafter\?/, '/docs/what-is-drafter/', 'What is Drafter?'],
    [/^What’s new/, '/docs/whats-new/', 'What’s new'],
  ] as const) {
    test(`${title} opens the page in a new tab`, async ({ page }) => {
      await start(page);
      // What's new is About's (2026-11-09); What is Drafter? stays in Help.
      if (title === 'What’s new') await openAbout(page);
      else {
        await helpButton(page).click();
        await expect(helpMenu(page)).toBeVisible();
      }
      const opened = page.context().waitForEvent('page');
      await item(page, name).click();
      const tab = await opened;
      await tab.waitForLoadState();
      expect(new URL(tab.url()).pathname).toBe(path);
      await expect(tab.getByRole('heading', { level: 1 })).toHaveText(title);
      await tab.close();
      await expect(editor(page)).toContainText('INT. KITCHEN - NIGHT');
    });
  }
});
