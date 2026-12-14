import { expect, type Page, test } from './fixtures';
import { pressToolbarButton, showView, stored } from './modules';
import { drafterDatabase, sampleSeenRows } from './seed';

const editor = (page: Page) => page.locator('.cm-content');
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
const palette = (page: Page) => page.getByRole('dialog', { name: 'Command palette' });
const toolbarField = (page: Page) => page.getByRole('button', { name: 'Go to scene or command' });

const SWITCHES = {
  matchSystem: 'Match system appearance',
  spellcheck: 'Spellcheck',
  strict: 'Strict Fountain',
  lineNumbers: 'Line numbers',
  typewriter: 'Typewriter scrolling',
  structureStrip: 'Structure strip',
  sprintSound: 'Sprint sound',
} as const;
const toggle = (page: Page, name: keyof typeof SWITCHES) =>
  dialog(page).getByRole('switch', { name: SWITCHES[name] });
const textSize = (page: Page) => dialog(page).getByLabel('Text size');

/** Loads the app and waits until the script is open and the settings have been read. */
async function start(page: Page) {
  await page.goto('/');
  await expect(editor(page)).toBeAttached();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<boolean>((resolve) => {
            const open = indexedDB.open('drafter');
            open.onerror = () => resolve(false);
            open.onsuccess = () => {
              const db = open.result;
              const ok = db.objectStoreNames.contains('projects');
              db.close();
              resolve(ok);
            };
          }),
      ),
    )
    .toBe(true);
}

/** The Source tab, which a phone doesn't show to begin with. */
async function showSource(page: Page) {
  if (!(await editor(page).isVisible())) await showView(page, 'Source');
  await expect(editor(page)).toBeVisible();
}

async function openSettings(page: Page) {
  await page.keyboard.press('ControlOrMeta+,');
  await expect(dialog(page)).toBeVisible();
}

async function closeSettings(page: Page) {
  await dialog(page).getByRole('button', { name: 'Done' }).click();
  await expect(dialog(page)).toBeHidden();
}

/** Replaces the text with `text`, typed in one go. */
async function setText(page: Page, text: string) {
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(text);
}

/** The numbers in the leftmost gutter, if it is the line numbers. */
const numbers = (page: Page) =>
  page.locator('.cm-gutters .cm-gutter').first().locator('.cm-gutterElement');
const lineNumbersGutter = (page: Page) => page.locator('.cm-gutters > .cm-lineNumbers');
const barButton = (page: Page) => page.getByRole('button', { name: 'Line numbers', exact: true });

test.beforeEach(async ({ page }) => {
  await start(page);
  await showSource(page);
});

test.describe('the dialog', () => {
  test('opens with Mod+, and shows the defaults', async ({ page }) => {
    await openSettings(page);
    await expect(toggle(page, 'matchSystem')).not.toBeChecked();
    await expect(toggle(page, 'spellcheck')).toBeChecked();
    await expect(toggle(page, 'strict')).not.toBeChecked();
    await expect(toggle(page, 'lineNumbers')).not.toBeChecked();
    await expect(toggle(page, 'structureStrip')).not.toBeChecked();
    await expect(textSize(page)).toHaveValue('1');
    await expect(textSize(page).locator('option')).toHaveText([
      '90%',
      '100%',
      '115%',
      '130%',
      '150%',
    ]);
    // Page colour (fresh-look design §4): paper by default, in both themes; on screen only.
    const pageColor = dialog(page).getByLabel('Page colour');
    await expect(pageColor).toHaveValue('paper');
    await expect(pageColor.locator('option')).toHaveText([
      'Paper',
      'Bright white',
      'Soft white',
      'Cream',
      'Dark',
    ]);
    await expect(pageColor).toHaveAccessibleDescription(
      'The pages drawn beside your writing: paper, a brighter, softer, or creamier white, or a dark page for writing at night. Printing, the PDF, and every export are always on white paper.',
    );
    // Preview paper (2026-12-14): a Markdown document's preview on a sheet, or on none, the default.
    const previewPaper = dialog(page).getByLabel('Preview paper');
    await expect(previewPaper).toHaveValue('none');
    await expect(previewPaper.locator('option')).toHaveText([
      'No paper',
      'Paper',
      'Bright white',
      'Soft white',
      'Cream',
    ]);
    const paper = dialog(page).getByLabel('Paper for Markdown PDFs');
    await expect(paper).toHaveValue('letter');
    await expect(paper.locator('option')).toHaveText(['US Letter', 'A4']);
    await expect(paper).toHaveAccessibleDescription(
      'The paper size of a Markdown document’s PDF. Screenplays and stage plays use their template’s paper.',
    );
  });

  test('opens from the palette', async ({ page }) => {
    await toolbarField(page).click();
    await expect(palette(page)).toBeVisible();
    await palette(page).locator('input').fill('Settings');
    await palette(page)
      .getByRole('option', { name: /^Settings…/ })
      .click();
    await expect(dialog(page)).toBeVisible();
  });

  test('works from the keyboard, and gives focus back when it closes', async ({
    page,
    isMobile,
    browserName,
  }) => {
    test.skip(!!isMobile, 'a phone has no keyboard to start from');
    await editor(page).click();
    await openSettings(page);
    // Focus is inside the dialog, and Tab stays there.
    const inside = () => dialog(page).evaluate((d) => d.contains(document.activeElement));
    expect(await inside()).toBe(true);
    await expect(textSize(page)).toBeFocused();
    // Tab goes through the settings (the text size, the two contrast sliders, the switches, the spelling language, the
    // licences link, a switch for each module, the About section's button, Done) without leaving
    // the dialog. The section list comes before them, so it is Shift+Tab from the first. (WebKit's
    // Tab skips buttons and checkboxes unless the system asks otherwise.)
    if (browserName !== 'webkit') {
      const controls = await dialog(page)
        .locator(
          '.settings-body :is(select, input[type="checkbox"], input[type="range"], button, a[href]), .settings-foot button',
        )
        .count();
      for (let i = 1; i < controls; i++) {
        await page.keyboard.press('Tab');
        expect(await inside()).toBe(true);
      }
      await expect(dialog(page).getByRole('button', { name: 'Done' })).toBeFocused();
    }
    // A switch toggles with Space.
    await toggle(page, 'strict').focus();
    await page.keyboard.press('Space');
    await expect(toggle(page, 'strict')).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await expect(editor(page)).toBeFocused();
  });

  // Settings in sections (fresh-look design §5): a list of the sections beside the settings,
  // which all stay in one column, so none is hidden and each is reached by Tab as before.
  test('Settings has sections and every setting is still reachable by keyboard', async ({
    page,
    isMobile,
    browserName,
  }) => {
    await openSettings(page);
    const sections = dialog(page).getByRole('navigation', { name: 'Settings sections' });
    const NAMES = ['General', 'Writing', 'Script', 'Spelling', 'Files', 'Modules', 'About'];
    await expect(sections.getByRole('button')).toHaveText(NAMES);
    for (const name of NAMES)
      await expect(dialog(page).getByRole('region', { name, exact: true })).toBeAttached();
    // The first section is the current one to begin with.
    await expect(sections.getByRole('button', { name: 'General' })).toHaveAttribute(
      'aria-current',
      'location',
    );
    // Choosing a section brings it into view, says it is the current one, and moves focus to its
    // heading, so the next Tab is its first setting.
    await sections.getByRole('button', { name: 'Spelling' }).click();
    const spelling = dialog(page).getByRole('region', { name: 'Spelling', exact: true });
    await expect(spelling.getByRole('heading', { name: 'Spelling' })).toBeInViewport();
    await expect(spelling.getByRole('heading', { name: 'Spelling' })).toBeFocused();
    await expect(sections.getByRole('button', { name: 'Spelling' })).toHaveAttribute(
      'aria-current',
      'location',
    );
    if (!isMobile && browserName !== 'webkit') {
      await page.keyboard.press('Tab');
      await expect(toggle(page, 'spellcheck')).toBeFocused();
    }
    // Every setting is in the dialog, shown (none behind a section that isn't chosen).
    for (const name of Object.values(SWITCHES))
      await expect(dialog(page).getByRole('switch', { name })).toBeVisible();
    for (const label of [
      'Text size',
      'Page colour',
      'Preview paper',
      'Colors for changes',
      'Spelling language',
      'Paper for Markdown PDFs',
    ])
      await expect(dialog(page).getByLabel(label)).toBeVisible();
    // Where each one lives.
    const where: Array<[string, string]> = [
      ['General', 'Text size'],
      ['General', 'Page colour'],
      ['General', 'Preview paper'],
      ['General', 'Match system appearance'],
      ['Writing', 'Typewriter scrolling'],
      ['Writing', 'Element bar'],
      ['Writing', 'Structure strip'],
      ['Writing', 'Sprint sound'],
      ['Script', 'Strict Fountain'],
      ['Script', 'Colors for changes'],
      ['Spelling', 'Spellcheck'],
      ['Spelling', 'Spelling language'],
      ['Files', 'Paper for Markdown PDFs'],
    ];
    for (const [section, label] of where)
      await expect(
        dialog(page).getByRole('region', { name: section, exact: true }).getByLabel(label),
        `${label} in ${section}`,
      ).toBeAttached();
    // Scrolling the settings by hand moves the current section along.
    await dialog(page)
      .getByRole('region', { name: 'About', exact: true })
      .evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await expect(sections.getByRole('button', { name: 'About' })).toHaveAttribute(
      'aria-current',
      'location',
    );
  });

  test('the About section says which version this is', async ({ page }) => {
    await openSettings(page);
    const about = dialog(page).getByRole('region', { name: 'About', exact: true });
    await expect(about).toContainText(/Drafter v\d+\.\d+\.\d+/);
    await about.getByRole('button', { name: 'About Drafter…' }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'Drafter', exact: true })).toBeVisible();
  });

  test('opens in the middle of the window', async ({ page }) => {
    await openSettings(page);
    // Once it has risen into place (the one motion).
    await dialog(page).evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {}))),
    );
    const box = await dialog(page).boundingBox();
    const viewport = page.viewportSize();
    expect(box).not.toBeNull();
    expect(viewport).not.toBeNull();
    if (!box || !viewport) return;
    // Within a pixel of the middle, across and down (a dialog taller than the window is as tall as it may be, centered).
    expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y + box.height / 2 - viewport.height / 2)).toBeLessThanOrEqual(1);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
  });

  test('fits a phone', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a phone only');
    await openSettings(page);
    const box = await dialog(page).boundingBox();
    const viewport = page.viewportSize();
    expect(box && viewport && box.x >= 0 && box.x + box.width <= viewport.width).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  });
});

test('remembers settings after a reload', async ({ page }) => {
  await openSettings(page);
  await toggle(page, 'spellcheck').uncheck();
  await toggle(page, 'strict').check();
  await toggle(page, 'lineNumbers').check();
  await toggle(page, 'matchSystem').check();
  await textSize(page).selectOption('1.3');
  await closeSettings(page);
  await expect
    .poll(() => stored(page))
    .toEqual({
      spellcheck: false,
      strict: true,
      lineNumbers: true,
      matchSystem: true,
      textSize: 1.3,
    });

  await page.reload();
  await expect(editor(page)).toBeAttached();
  await openSettings(page);
  await expect(toggle(page, 'spellcheck')).not.toBeChecked();
  await expect(toggle(page, 'strict')).toBeChecked();
  await expect(toggle(page, 'lineNumbers')).toBeChecked();
  await expect(toggle(page, 'matchSystem')).toBeChecked();
  await expect(textSize(page)).toHaveValue('1.3');
});

test('Page colour is kept, and an older visit without it opens on paper', async ({ page }) => {
  // The settings an older Drafter kept: none of them is Page colour.
  expect(Object.keys(await stored(page))).not.toContain('pageColor');
  await expect(page.locator('html')).toHaveAttribute('data-page-color', 'paper');
  await openSettings(page);
  await dialog(page).getByLabel('Page colour').selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-page-color', 'dark');
  await closeSettings(page);
  await expect.poll(() => stored(page)).toEqual({ pageColor: 'dark' });
  await page.reload();
  await expect(editor(page)).toBeAttached();
  await expect(page.locator('html')).toHaveAttribute('data-page-color', 'dark');
  await openSettings(page);
  await expect(dialog(page).getByLabel('Page colour')).toHaveValue('dark');
});

test("the browser's spellcheck stays off in the Source pane, and the switch turns Drafter's on and off", async ({
  page,
}) => {
  // Drafter's own spellcheck replaces the browser's there (Plan D, Call 18).
  await expect(editor(page)).toHaveAttribute('spellcheck', 'false');
  await setText(page, 'INT. HALL - DAY\n\nThe phnoe rings.\n');
  await expect(page.locator('.cm-misspelled')).toHaveText('phnoe');
  await openSettings(page);
  await expect(
    dialog(page).getByText(
      'Underline misspelled words in the Source pane, with Drafter’s own dictionary, which works offline.',
    ),
  ).toBeVisible();
  await toggle(page, 'spellcheck').uncheck();
  await expect(page.locator('.cm-misspelled')).toHaveCount(0);
  await expect(editor(page)).toHaveAttribute('spellcheck', 'false');
  await toggle(page, 'spellcheck').check();
  await expect(editor(page)).toHaveAttribute('spellcheck', 'false');
  await expect(page.locator('.cm-misspelled')).toHaveText('phnoe');
  await toggle(page, 'spellcheck').uncheck();
  await closeSettings(page);
  await page.reload();
  await expect(editor(page)).toHaveAttribute('spellcheck', 'false');
});

test.describe('the text size', () => {
  test('scales the Source pane', async ({ page }) => {
    const fontSize = () => editor(page).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    // A short line that never wraps: the first line drawn is whichever the first visit's scroll leaves
    // at the top, which can be a long paragraph whose height depends on the pane.
    const lineHeight = () =>
      page
        .locator('.cm-line', { hasText: 'INT. KITCHEN - NIGHT' })
        .first()
        .evaluate((el) => el.getBoundingClientRect().height);
    const base = await fontSize();
    const baseLine = await lineHeight();
    await openSettings(page);
    await textSize(page).selectOption('1.5');
    await expect.poll(fontSize).toBeCloseTo(base * 1.5, 1);
    await expect.poll(lineHeight).toBeCloseTo(baseLine * 1.5, 0);
    await textSize(page).selectOption('0.9');
    await expect.poll(fontSize).toBeCloseTo(base * 0.9, 1);
  });

  test('scales the Script pane at 100%, and the pages stay the same', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'the two panes share a wide screen');
    const sheet = page.locator('.drafter-page').first();
    await expect(sheet).toBeVisible();
    await page.getByRole('button', { name: '100%', exact: true }).click();
    const width = () => sheet.evaluate((el) => el.getBoundingClientRect().width);
    const pages = () => page.locator('.drafter-page').count();
    const before = await width();
    const count = await pages();
    await openSettings(page);
    await textSize(page).selectOption('1.5');
    await expect.poll(width).toBeCloseTo(before * 1.5, -1);
    expect(await pages()).toBe(count);
    // Fit width fills the pane whatever the size.
    await closeSettings(page);
    await page.getByRole('button', { name: 'Fit width', exact: true }).click();
    const fitted = await width();
    await openSettings(page);
    await textSize(page).selectOption('0.9');
    await closeSettings(page);
    await expect.poll(width).toBeCloseTo(fitted, -1);
  });

  test('is still set after a reload', async ({ page }) => {
    await openSettings(page);
    await textSize(page).selectOption('1.15');
    await closeSettings(page);
    await page.reload();
    await expect(editor(page)).toBeAttached();
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.style.getPropertyValue('--text-scale')),
      )
      .toBe('1.15');
  });
});

test.describe('a fresh visit', () => {
  // Like every test's storage, but with no theme chosen yet: a browser Drafter has never seen.
  test.use({
    colorScheme: 'light',
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://localhost:${Number(process.env.E2E_PORT ?? 4173)}`,
          localStorage: [
            { name: 'drafter-tour-v1', value: 'true' },
            { name: 'drafter-storage-toast-v1', value: 'true' },
          ],
          indexedDB: [drafterDatabase(sampleSeenRows)],
        },
      ],
    },
  });

  test('a fresh visit on a light system opens dark', async ({ page }) => {
    // Dark is the default on every first visit, whatever the system says (2026-11-01), and Match
    // system appearance stays off until the writer turns it on.
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await openSettings(page);
    await expect(toggle(page, 'matchSystem')).not.toBeChecked();
    await closeSettings(page);
    await page.reload();
    await expect(editor(page)).toBeAttached();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  });

  test('a theme picked by hand wins from then on', async ({ page }) => {
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await pressToolbarButton(page, 'Switch to light theme');
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await page.reload();
    await expect(editor(page)).toBeAttached();
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await openSettings(page);
    await expect(toggle(page, 'matchSystem')).not.toBeChecked();
  });
});

test.describe('the appearance', () => {
  test.use({ colorScheme: 'light' });

  test("a returning visitor's theme is untouched", async ({ page }) => {
    // The first load stored the sample, so a reload is no first visit, even once no theme is
    // stored: Drafter stays dark, its default, on a light system, and the setting stays off.
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.evaluate(() => localStorage.removeItem('nuxt-color-mode'));
    await page.reload();
    await expect(editor(page)).toBeAttached();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await openSettings(page);
    await expect(toggle(page, 'matchSystem')).not.toBeChecked();
  });

  test('follows the system appearance when asked', async ({ page }) => {
    const html = page.locator('html');
    // Drafter starts dark, whatever the system says.
    await expect(html).toHaveClass(/\bdark\b/);
    await openSettings(page);
    await toggle(page, 'matchSystem').check();
    await expect(html).toHaveClass(/\blight\b/);
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(html).toHaveClass(/\bdark\b/);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(html).toHaveClass(/\blight\b/);
    // Turning it off returns to the theme that was chosen before.
    await toggle(page, 'matchSystem').uncheck();
    await expect(html).toHaveClass(/\bdark\b/);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(html).toHaveClass(/\bdark\b/);
  });

  test('keeps following after a reload', async ({ page }) => {
    await openSettings(page);
    await toggle(page, 'matchSystem').check();
    await closeSettings(page);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await expect(editor(page)).toBeAttached();
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect
      .poll(() => page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches))
      .toBe(true);
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  });

  test('choosing a theme by hand stops following the system', async ({ page }) => {
    await openSettings(page);
    await toggle(page, 'matchSystem').check();
    await closeSettings(page);
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await pressToolbarButton(page, 'Switch to dark theme');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect.poll(async () => (await stored(page)).matchSystem).toBe(false);
    await openSettings(page);
    await expect(toggle(page, 'matchSystem')).not.toBeChecked();
  });
});

test.describe('Strict Fountain', () => {
  const TEXT = 'INT. HALL - DAY\nShe waits.\n';

  test('raises the Strict Fountain rules to warnings', async ({ page }) => {
    await setText(page, TEXT);
    await expect(page.locator('.cm-lint-marker-info').first()).toBeVisible();
    await expect(page.locator('.cm-lint-marker-warning')).toHaveCount(0);
    await openSettings(page);
    await toggle(page, 'strict').check();
    await expect(page.locator('.cm-lint-marker-warning').first()).toBeVisible();
    await toggle(page, 'strict').uncheck();
    await expect(page.locator('.cm-lint-marker-info').first()).toBeVisible();
    await expect(page.locator('.cm-lint-marker-warning')).toHaveCount(0);
  });

  test('is on again for the next text typed after a reload', async ({ page }) => {
    await openSettings(page);
    await toggle(page, 'strict').check();
    await closeSettings(page);
    await page.reload();
    await showSource(page);
    await setText(page, TEXT);
    await expect(page.locator('.cm-lint-marker-warning').first()).toBeVisible();
  });
});

test.describe('line numbers', () => {
  test("toggles line numbers from the Source pane's bar and remembers them", async ({ page }) => {
    await expect(lineNumbersGutter(page)).toHaveCount(0);
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'false');
    await barButton(page).click();
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'true');
    // The leftmost gutter numbers the lines from 1, and line 17 reads 17.
    await expect(page.locator('.cm-gutters .cm-gutter').first()).toHaveClass(/\bcm-lineNumbers\b/);
    await expect(numbers(page).getByText('17', { exact: true })).toBeVisible();
    // Line 1 is above the first visit's scroll: go to the top to see it.
    await editor(page).click();
    await page.keyboard.press('ControlOrMeta+Home');
    await expect(numbers(page).getByText('1', { exact: true })).toBeVisible();
    await expect.poll(async () => (await stored(page)).lineNumbers).toBe(true);

    await page.reload();
    await showSource(page);
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(numbers(page).getByText('17', { exact: true })).toBeVisible();

    await barButton(page).click();
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(lineNumbersGutter(page)).toHaveCount(0);
  });

  test('the number is the line Go to line goes to', async ({ page }) => {
    await barButton(page).click();
    await toolbarField(page).click();
    await palette(page).locator('input').fill('17');
    await palette(page)
      .getByRole('option', { name: /Go to line 17/ })
      .click();
    const cursor = page.locator('.cm-cursor-primary');
    await expect(cursor).toBeVisible();
    const at = await cursor.evaluate((el) => el.getBoundingClientRect().top);
    const number = numbers(page).getByText('17', { exact: true });
    const numberAt = await number.evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(at - numberAt)).toBeLessThan(12);
  });

  test('the dialog, the bar, and the palette agree', async ({ page }) => {
    await openSettings(page);
    await toggle(page, 'lineNumbers').check();
    await closeSettings(page);
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'true');

    await toolbarField(page).click();
    await expect(palette(page).getByRole('option', { name: 'Show line numbers' })).toHaveCount(0);
    await palette(page).locator('input').fill('line numbers');
    await palette(page).getByRole('option', { name: 'Hide line numbers' }).click();
    await expect(lineNumbersGutter(page)).toHaveCount(0);
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'false');

    await toolbarField(page).click();
    await palette(page).locator('input').fill('line numbers');
    await palette(page).getByRole('option', { name: 'Show line numbers' }).click();
    await expect(lineNumbersGutter(page)).toHaveCount(1);
    await openSettings(page);
    await expect(toggle(page, 'lineNumbers')).toBeChecked();
  });

  test('the bar button works from the keyboard', async ({ page }) => {
    await barButton(page).focus();
    await page.keyboard.press('Enter');
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Space');
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'false');
  });
});

test('keeps settings after switching scripts', async ({ page, isMobile }) => {
  await openSettings(page);
  await toggle(page, 'lineNumbers').check();
  await toggle(page, 'spellcheck').uncheck();
  await toggle(page, 'strict').check();
  await closeSettings(page);

  // A new screenplay is a load into the one editor.
  await page.keyboard.press('ControlOrMeta+Alt+n');
  await expect(editor(page)).toContainText('Untitled Screenplay');
  if (isMobile) await showSource(page);
  await expect(lineNumbersGutter(page)).toHaveCount(1);
  await expect(editor(page)).toHaveAttribute('spellcheck', 'false');
  await expect(barButton(page)).toHaveAttribute('aria-pressed', 'true');

  await setText(page, 'INT. HALL - DAY\nShe waits.\n');
  await expect(page.locator('.cm-lint-marker-warning').first()).toBeVisible();
});

test.describe('reopening at once', () => {
  // The dialog's open state is mirrored in `settingsOpen`; a reopen pressed right after a close
  // must neither be ignored (Escape) nor be undone by the close that is still on its way (Done).
  test('opens again when Mod+, follows Escape at once', async ({ page }) => {
    await start(page);
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('ControlOrMeta+,');
      await expect(dialog(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await page.keyboard.press('ControlOrMeta+,');
      await expect(dialog(page)).toBeVisible();
      // And it stays: no late close takes it away.
      await page.waitForTimeout(150);
      await expect(dialog(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog(page)).toBeHidden();
    }
  });

  test('stays open when Mod+, follows Done at once', async ({ page }) => {
    await start(page);
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('ControlOrMeta+,');
      await expect(dialog(page)).toBeVisible();
      await dialog(page).getByRole('button', { name: 'Done' }).click();
      await page.keyboard.press('ControlOrMeta+,');
      await page.waitForTimeout(150);
      await expect(dialog(page)).toBeVisible();
      await dialog(page).getByRole('button', { name: 'Done' }).click();
      await expect(dialog(page)).toBeHidden();
    }
  });
});

// The spellcheck's settings (Plan D, Calls 3, 8, and 9): the language, notes and boneyard, My
// dictionary, and where the dictionaries' licences are.
test.describe('spelling', () => {
  const marks = (page: Page) => page.locator('.cm-misspelled');
  const expectMarks = (page: Page, words: string[]) =>
    expect.poll(() => marks(page).allTextContents(), { timeout: 10_000 }).toEqual(words);
  const myDictionary = (page: Page) => dialog(page).getByRole('list', { name: 'My dictionary' });

  /** Keeps a setting in Drafter's settings table, as Settings would, and loads the page again. */
  async function withSetting(page: Page, key: string, value: unknown) {
    await page.evaluate(
      ([key, value]) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('drafter');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('settings', 'readwrite');
            tx.objectStore('settings').put({ key, value });
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
      [key, value] as const,
    );
    await page.reload();
    await expect(editor(page)).toBeAttached();
    await showSource(page);
  }

  test('chooses British English', async ({ page }) => {
    await setText(page, 'INT. HALL - DAY\n\nThe colour of the color.\n');
    await expectMarks(page, ['colour']);
    await openSettings(page);
    const language = dialog(page).getByLabel('Spelling language');
    await expect(language).toHaveValue('en-US');
    await expect(language.locator('option')).toHaveText(['US English', 'British English']);
    await language.selectOption({ label: 'British English' });
    await expect.poll(async () => (await stored(page)).spellLanguage).toBe('en-GB');
    await closeSettings(page);
    await expectMarks(page, ['color']);
    // Check notes and boneyard is off, and here.
    await openSettings(page);
    await expect(
      dialog(page).getByRole('switch', { name: 'Check notes and boneyard' }),
    ).not.toBeChecked();
  });

  test('removes a word from My dictionary and it is marked again', async ({ page }) => {
    await withSetting(page, 'personalDictionary', ['Quorravel', 'phnoe']);
    await setText(page, 'INT. HALL - DAY\n\nThe phnoe and the drowr in Quorravel.\n');
    await expectMarks(page, ['drowr']);
    await openSettings(page);
    await expect(myDictionary(page).getByRole('listitem')).toHaveText([
      /^Quorravel\s*Remove\s*$/,
      /^phnoe\s*Remove\s*$/,
    ]);
    await myDictionary(page).getByRole('button', { name: 'Remove phnoe' }).click();
    await expect(myDictionary(page).getByRole('listitem')).toHaveText([/^Quorravel\s*Remove\s*$/]);
    await expect.poll(async () => (await stored(page)).personalDictionary).toEqual(['Quorravel']);
    // Checked again at once, with the dialog still open.
    await expectMarks(page, ['phnoe', 'drowr']);
    // Focus doesn't drop to the page: it goes to the next Remove, or the list's place.
    await expect(
      myDictionary(page).getByRole('button', { name: 'Remove Quorravel' }),
    ).toBeFocused();
    await myDictionary(page).getByRole('button', { name: 'Remove Quorravel' }).click();
    await expect(dialog(page).getByText('No words yet.', { exact: false })).toBeVisible();
    await expectMarks(page, ['phnoe', 'drowr', 'Quorravel']);
  });

  test('links to the licences page', async ({ page }) => {
    await openSettings(page);
    await expect(dialog(page).getByRole('link', { name: 'Third-party licences' })).toHaveAttribute(
      'href',
      '/docs/licences/',
    );
  });
});
