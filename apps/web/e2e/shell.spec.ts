import AxeBuilder from '@axe-core/playwright';
import { newScreenplay } from './bulk-snapshot';
import { expect, type Locator, type Page, test } from './fixtures';
import {
  closeSettings,
  openSettings,
  pressToolbarButton,
  runCommand,
  setText,
  settingsDialog,
  showView,
  start,
} from './modules';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function violations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(', ')}`);
}

test.describe('on a desktop', () => {
  test.skip(({ isMobile }) => !!isMobile, 'two panes need a wide screen');

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('tablist', { name: 'Inspector' })).toBeVisible();
  });

  test('shows the editor on the left and the Inspector, on Script, on the right', async ({
    page,
  }) => {
    // The left pane is the editor, with no tabs of its own (fresh-look design §3.2).
    await expect(page.getByRole('tablist')).toHaveCount(1);
    const editor = page.getByRole('region', { name: 'Source' });
    await expect(editor).toContainText('Title: The Call');
    await expect(editor.getByRole('textbox', { name: 'Source' })).toBeVisible();
    await expect(page.locator('[data-pane="left"] [data-tour="source"]')).toBeVisible();
    const inspector = page.getByRole('tablist', { name: 'Inspector' });
    await expect(inspector.getByRole('tab', { name: 'Script' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    // A script's row (Call 14), then More.
    await expect(inspector.getByRole('tab')).toHaveText([
      'Script',
      'Outline',
      'Cards',
      'Stats',
      'Scaffold',
    ]);
    await expect(
      page.locator('[data-pane="right"]').getByRole('button', { name: 'More tabs' }),
    ).toBeVisible();
    await expect(page.locator('[data-pane="right"] [data-tour="script"]')).toBeVisible();
  });

  test('gives the editor a 36px header with its toggles as icon buttons', async ({ page }) => {
    const header = page.locator('[data-pane="left"] .head');
    const box = await header.boundingBox();
    expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(36);
    expect(Math.round(box?.height ?? 99)).toBeLessThanOrEqual(38);
    const group = page.getByRole('group', { name: 'Source view' });
    for (const name of [
      'Line numbers',
      'Typewriter scrolling',
      'Sync scrolling',
      'Typewriter sounds',
    ]) {
      const button = group.getByRole('button', { name, exact: true });
      await expect(button).toHaveAttribute('aria-pressed', /^(true|false)$/);
      const b = await button.boundingBox();
      expect(`${Math.round(b?.width ?? 0)}x${Math.round(b?.height ?? 0)}`, name).toBe('30x30');
      // An icon, not words.
      await expect(button).toHaveText('');
    }
    const numbers = group.getByRole('button', { name: 'Line numbers' });
    const before = await numbers.getAttribute('aria-pressed');
    await numbers.click();
    await expect(numbers).toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true');
  });

  test('Show Script keeps the editor on the left', async ({ page }) => {
    // The bug (fresh-look review 1): from the Inspector, Show Script took the editor's pane.
    await page.locator('#tab-right-outline').click();
    await page.locator('#panel-outline').focus();
    await runCommand(page, 'Show Script');
    await expect(page.locator('#tab-right-script')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-pane="left"] .cm-content')).toBeVisible();
    await expect(page.locator('[data-pane="left"] #panel-script')).toHaveCount(0);
    // And Show Source, from anywhere, only puts the cursor in the editor.
    await runCommand(page, 'Show Source');
    await expect(page.locator('.cm-content')).toBeFocused();
    await expect(page.locator('#tab-right-script')).toHaveAttribute('aria-selected', 'true');
  });

  test('a view opened from the palette appears once, in the Inspector', async ({ page }) => {
    // The bug (fresh-look review 2): a palette view was added to both panes' strips.
    for (const [command, name] of [
      ['Show Cards', 'Cards'],
      ['Show Notes', 'Notes'],
      ['Show stats', 'Stats'],
      ['Show Problems', 'Problems'],
      ['Show Outline', 'Outline'],
    ] as const) {
      await runCommand(page, command);
      const tab = page.getByRole('tab', { name: new RegExp(`^${name}\\b`) });
      await expect(tab).toHaveCount(1);
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(
        page
          .getByRole('tablist', { name: 'Inspector' })
          .getByRole('tab', { name: new RegExp(`^${name}\\b`) }),
      ).toHaveCount(1);
      await expect(page.locator('[data-pane="left"] .cm-content')).toBeVisible();
      await expect(page.locator('[data-pane="left"] [role="tabpanel"]')).toHaveCount(0);
    }
  });

  test("the Script's tools sit in the Inspector header", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const header = page.locator('[data-pane="right"] .head');
    const tools = header.locator('#inspector-tools');
    await expect(tools.getByRole('group', { name: 'Zoom' })).toBeVisible();
    await expect(tools.getByRole('button', { name: 'Fit width' })).toBeVisible();
    await expect(tools.getByRole('button', { name: '100%' })).toBeVisible();
    await expect(tools.getByRole('button', { name: 'Changes', exact: true })).toBeVisible();
    await expect(tools).toContainText('Page 1 of 2');
    // One row: the tools are level with the tabs, and nothing sits between the header and the page.
    const tab = await page.locator('#tab-right-script').boundingBox();
    const zoom = await tools.getByRole('group', { name: 'Zoom' }).boundingBox();
    expect(
      Math.abs((tab?.y ?? 0) + (tab?.height ?? 0) / 2 - ((zoom?.y ?? 0) + (zoom?.height ?? 0) / 2)),
    ).toBeLessThanOrEqual(2);
    await expect(page.locator('[data-pane="right"] > .slim')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'More tools' })).toHaveCount(0);
  });

  test("the Inspector's tabs fold into More when narrow, at 200% zoom too", async ({ page }) => {
    // The window is narrowed to 1024 CSS px (as wide as a 2048px window at 200% zoom; the zoom
    // itself isn't emulated), then the Inspector is made as narrow as the divider lets it be.
    await page.setViewportSize({ width: 1024, height: 700 });
    const header = page.locator('[data-pane="right"] .head');
    const fits = () =>
      header.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const shown = [...el.querySelectorAll<HTMLElement>('[role="tab"], button')].filter(
          (b) => getComputedStyle(b).visibility !== 'hidden' && b.getClientRects().length > 0,
        );
        return {
          overflow: el.scrollWidth > el.clientWidth,
          clipped: shown
            .filter((b) => {
              const r = b.getBoundingClientRect();
              return r.right > box.right + 0.5 || r.left < box.left - 0.5;
            })
            .map((b) => b.textContent?.trim()),
        };
      });
    // The tools fold into "⋯" first.
    const fold = page.getByRole('button', { name: 'More tools' });
    await expect(fold).toBeVisible();
    // Measured after a frame or two, under load later still: asked until it holds.
    await expect.poll(fits).toEqual({ overflow: false, clipped: [] });
    await fold.click();
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    const panel = page.getByRole('group', { name: 'View tools' });
    await expect(panel.getByRole('button', { name: 'Fit width' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(fold).toBeFocused();
    // Then tabs move into More from the right; the one showing stays.
    const divider = page.getByRole('separator', { name: 'Resize panes' });
    await divider.focus();
    await page.keyboard.press('End');
    await expect(divider).toHaveAttribute('aria-valuenow', '75');
    const row = page.getByRole('tablist', { name: 'Inspector' }).getByRole('tab');
    await expect.poll(() => row.count()).toBeLessThan(5);
    await expect(row.first()).toHaveText('Script');
    await expect.poll(fits).toEqual({ overflow: false, clipped: [] });
    const visible = await row.allTextContents();
    await page.locator('[data-pane="right"]').getByRole('button', { name: 'More tabs' }).click();
    const menu = page.getByRole('menu', { name: 'More tabs' });
    const items = (await menu.getByRole('menuitem').allTextContents()).map((t) => t.trim());
    for (const name of ['Outline', 'Cards', 'Stats', 'Scaffold']) {
      expect(visible.map((t) => t.trim()).includes(name) || items.includes(name), name).toBe(true);
    }
    // A tab from More shows, and stays in the row while it shows.
    const hidden = ['Scaffold', 'Stats', 'Cards', 'Outline'].find((name) => items.includes(name));
    if (!hidden) throw new Error('no tab moved into More');
    await menu.getByRole('menuitem', { name: hidden, exact: true }).click();
    const chosen = page
      .getByRole('tablist', { name: 'Inspector' })
      .getByRole('tab', { name: hidden });
    await expect(chosen).toHaveAttribute('aria-selected', 'true');
    await expect(chosen).toBeFocused();
    await expect.poll(fits).toEqual({ overflow: false, clipped: [] });
  });

  test('leaves room between the logo and the toolbar buttons', async ({ page }) => {
    const logo = await page.getByRole('img', { name: 'Drafter' }).boundingBox();
    const open = await page.getByRole('button', { name: 'File', exact: true }).boundingBox();
    if (!logo || !open) throw new Error('the logo or the File button is missing');
    expect(open.x - (logo.x + logo.width)).toBeGreaterThanOrEqual(24);
  });

  test('draws the actions as 16px icons in borderless 30px buttons, no coloured circles', async ({
    page,
  }) => {
    const banner = page.getByRole('banner');
    await expect(banner.locator('.round')).toHaveCount(0);
    const open = banner.getByRole('button', { name: 'File', exact: true });
    const icon = await open.locator('.icon').boundingBox();
    const box = await open.boundingBox();
    if (!icon || !box) throw new Error('the File button or its icon is missing');
    expect(Math.round(icon.width)).toBe(16);
    expect(Math.round(box.height)).toBe(30);
    await expect(open).toHaveCSS('border-top-width', '0px');
    await expect(open).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    // Help is a text button with a chevron here (30px high, like Open); the rest are 30px squares.
    const help = await banner.getByRole('button', { name: 'Help', exact: true }).boundingBox();
    expect(Math.round(help?.height ?? 0)).toBe(30);
    for (const name of ['Structure', 'Focus', 'Switch to light theme']) {
      const b = await banner.getByRole('button', { name, exact: true }).boundingBox();
      expect(`${Math.round(b?.width ?? 0)}x${Math.round(b?.height ?? 0)}`, name).toBe('30x30');
    }
  });

  test('keeps the toolbar to one 44px bar', async ({ page }) => {
    const bar = await page.getByRole('banner').boundingBox();
    expect(bar?.height ?? 0).toBeGreaterThanOrEqual(40);
    expect(bar?.height ?? 99).toBeLessThanOrEqual(48);
  });

  test('puts the mark, the title, the chip, Open, Save, Export, the search, Structure, Focus, Help, and Theme in that order', async ({
    page,
  }) => {
    const banner = page.getByRole('banner');
    const xs = [];
    for (const target of [
      banner.getByRole('button', { name: 'Drafter menu' }),
      banner.locator('.title'),
      banner.getByRole('button', { name: 'Sample: start your own' }),
      banner.getByRole('button', { name: 'File', exact: true }),
      banner.getByRole('button', { name: 'Save', exact: true }),
      banner.getByRole('button', { name: 'Export', exact: true }),
      banner.getByRole('button', { name: /^Go to scene or command/ }),
      banner.getByRole('button', { name: 'Structure', exact: true }),
      banner.getByRole('button', { name: 'Focus', exact: true }),
      banner.getByRole('button', { name: 'Help', exact: true }),
      banner.getByRole('button', { name: 'Switch to light theme' }),
    ]) {
      xs.push((await target.boundingBox())?.x ?? -1);
    }
    expect(xs.every((x) => x >= 0)).toBe(true);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    await expect(banner.locator('.title')).toHaveText('The Call');
    // The template chip has left the toolbar: the Drafter menu and the status bar have it.
    await expect(banner.locator('.chip.template')).toHaveCount(0);
  });

  test('the title and chip truncate without pushing the search off-screen', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const long = `A ${'Very '.repeat(23)}Long Title`.slice(0, 120);
    expect(long).toHaveLength(120);
    await setText(page, `Title: ${long}\n\nINT. HALL - DAY\n\nShe waits.\n`);
    const title = page.getByRole('banner').locator('.title');
    await expect(title).toHaveText(long);
    await expect(title).toHaveAttribute('title', long);
    expect(await title.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await expect(title).toHaveCSS('text-overflow', 'ellipsis');
    const search = await page
      .getByRole('banner')
      .getByRole('button', { name: /^Go to scene or command/ })
      .boundingBox();
    expect(search).not.toBeNull();
    expect((search?.x ?? 0) + (search?.width ?? 0)).toBeLessThanOrEqual(1280);
    expect(search?.width ?? 0).toBeGreaterThanOrEqual(200);
    // Everything stays on one row.
    const bar = await page.getByRole('banner').boundingBox();
    expect(bar?.height ?? 99).toBeLessThanOrEqual(48);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      1280,
    );
  });

  test('the sample chip offers New screenplay, New stage play, New novel, New Markdown document, and Open a file…', async ({
    page,
  }) => {
    const chip = page.getByRole('banner').getByRole('button', { name: 'Sample: start your own' });
    await expect(chip).toContainText('Sample');
    await expect(chip).toContainText('Start your own');
    await chip.click();
    const items = page.getByRole('menu').getByRole('menuitem');
    await expect(items).toHaveText([
      'New screenplay',
      'New stage play',
      'New novel',
      'New Markdown document',
      'Open a file…',
    ]);
    await items.nth(1).click();
    await expect(page.locator('.cm-content')).toContainText('Title: Untitled Play');
    // A script of the writer's own: no sample chip, and the title says which script it is.
    await expect(chip).toHaveCount(0);
    await expect(page.getByRole('banner').locator('.title')).toHaveText('Untitled Play');
  });

  test('no element above the panes is taller than the toolbar', async ({ page }) => {
    const measure = () =>
      page.evaluate(() => {
        const bar = document.querySelector('header.toolbar') as HTMLElement;
        const top = document.querySelector('.top') as HTMLElement;
        return {
          bar: bar.getBoundingClientRect().height,
          others: Array.from(top.children)
            .filter((el) => el !== bar && !el.matches('[aria-label="Structure strip"], .strip'))
            .map((el) => ({
              what: el.className || el.tagName,
              height: el.getBoundingClientRect().height,
            }))
            .filter((o) => o.height > 0),
        };
      });
    // The sample: the sample bar has become the chip, so there is no banner above the panes.
    await expect(page.getByRole('region', { name: 'Sample' })).toHaveCount(0);
    const heights = await measure();
    expect(heights.others).toEqual([]);
    // The start-blank state is checked in first-samples.spec.ts, whose writer has met no sample.
  });

  test('chooses a tab with the keyboard, not by arrowing past it', async ({ page }) => {
    const right = page.getByRole('tablist', { name: 'Inspector' });
    await right.getByRole('tab', { name: 'Script' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(right.getByRole('tab', { name: 'Outline' })).toBeFocused();
    await expect(right.getByRole('tab', { name: 'Script' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.keyboard.press('Enter');
    await expect(right.getByRole('tab', { name: 'Outline' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    // The arrows wrap, and the editor stays where it is.
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(right.getByRole('tab').last()).toBeFocused();
    await expect(page.locator('[data-pane="left"] .cm-content')).toBeVisible();
  });

  test('marks the selected tab in forced-colors mode', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'forced colors are emulated in Chromium');
    // Windows High Contrast drops backgrounds and box-shadows, which is how
    // the selected tab normally stands out; a border survives.
    await page.emulateMedia({ forcedColors: 'active' });
    const right = page.getByRole('tablist', { name: 'Inspector' });
    const bottomBorder = (name: string) =>
      right.getByRole('tab', { name }).evaluate((el) => {
        const style = getComputedStyle(el);
        return `${style.borderBottomStyle} ${style.borderBottomWidth}`;
      });
    expect(await bottomBorder('Script')).toMatch(/^solid [1-9]/);
    expect(await bottomBorder('Outline')).not.toMatch(/^solid/);
  });

  test('draws the icons of icon-only buttons in forced-colors mode', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'forced colors are emulated in Chromium');
    // An icon is a mask over its background colour, which forced colours turn into Canvas, the
    // page's colour, so an icon-only button would be empty (main.css draws it in CanvasText).
    await page.emulateMedia({ forcedColors: 'active' });
    const canvas = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.backgroundColor = 'Canvas';
      document.body.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    const iconBackground = (button: Locator) =>
      button.locator('.iconify').evaluate((el) => getComputedStyle(el).backgroundColor);
    // The top bar's Structure, Focus, and theme, and the editor's toggles.
    const names = [
      'Structure',
      'Focus',
      /^Switch to (light|dark) theme$/,
      'Line numbers',
      'Typewriter scrolling',
    ];
    for (const name of names) {
      const button = page.getByRole('button', { name, exact: true });
      await expect(button).toBeVisible();
      expect(await iconBackground(button), String(name)).not.toBe(canvas);
    }
  });

  test('F6 moves between the editor and the Inspector', async ({ page }) => {
    const editor = page.getByRole('textbox', { name: 'Source' });
    await editor.click();
    await page.keyboard.press('F6');
    await expect(page.getByRole('tabpanel', { name: 'Script' })).toBeFocused();
    await page.keyboard.press('F6');
    await expect(editor).toBeFocused();
    // From another view in the Inspector, and from its tabs, too.
    await page.locator('#tab-right-outline').click();
    await expect(page.locator('#tab-right-outline')).toBeFocused();
    await page.keyboard.press('F6');
    await expect(editor).toBeFocused();
    await page.keyboard.press('F6');
    await expect(page.getByRole('tabpanel', { name: 'Outline' })).toBeFocused();
  });

  test('resizes the panes with the keyboard', async ({ page }) => {
    const divider = page.getByRole('separator', { name: 'Resize panes' });
    const leftWidth = async () =>
      (await page.getByRole('region', { name: 'Source' }).boundingBox())?.width ?? 0;
    await expect(divider).toHaveAttribute('aria-valuenow', '50');
    const before = await leftWidth();
    await divider.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(divider).toHaveAttribute('aria-valuenow', '45');
    await page.keyboard.press('Home');
    await expect(divider).toHaveAttribute('aria-valuenow', '25');
    await page.keyboard.press('End');
    await expect(divider).toHaveAttribute('aria-valuenow', '75');
    expect(await leftWidth()).toBeGreaterThan(before * 1.4);
  });

  test('switches to the light theme and remembers it', async ({ page }) => {
    await pressToolbarButton(page, 'Switch to light theme');
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible();
  });

  test('has no accessibility violations in either theme', async ({ page }) => {
    expect(await violations(page)).toEqual([]);
    await pressToolbarButton(page, 'Switch to light theme');
    await expect(page.locator('html')).toHaveClass(/\blight\b/);
    expect(await violations(page)).toEqual([]);
  });

  test('shows a focus ring on every control', async ({ page, browserName }) => {
    // WebKit on macOS skips buttons on Tab, as Safari does; Option-Tab reaches them.
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
    const unringed: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press(tab);
      const focused = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        // The focus ring is a 2 px outline. (A box-shadow doesn't count: the
        // selected tab's underline is one, focused or not.) The editor's text
        // has no ring (design §8): the caret shows where focus is. Other
        // controls inside the editor, such as the search panel's, ring themselves.
        if (el.closest('.cm-content')) return null;
        const style = getComputedStyle(el);
        const ringed = style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) >= 2;
        return {
          name: `${el.tagName.toLowerCase()} ${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 24)}`,
          ringed,
        };
      });
      if (!focused || seen.has(focused.name)) continue;
      seen.add(focused.name);
      if (!focused.ringed) unringed.push(focused.name);
    }
    expect(seen.size).toBeGreaterThan(8);
    expect(unringed).toEqual([]);
  });

  test('rings no element the app focuses for a screen reader, and not the editor', async ({
    page,
  }) => {
    // Design §8 (Call 11): a heading focused by script, so a screen reader reads it, needs no ring,
    // and the editor shows its focus with the caret, not a box around the whole pane.
    const outline = (el: Element) => getComputedStyle(el).outlineStyle;
    await page.evaluate(() => {
      const heading = document.createElement('h2');
      heading.id = 'focus-probe';
      heading.tabIndex = -1;
      heading.textContent = 'Characters';
      document.querySelector('main')?.append(heading);
      heading.focus({ focusVisible: true } as FocusOptions);
    });
    const heading = page.locator('#focus-probe');
    await expect(heading).toBeFocused();
    expect(await heading.evaluate(outline)).toBe('none');

    await page.locator('.cm-content').first().click();
    await expect(page.locator('.cm-editor.cm-focused').first()).toBeVisible();
    expect(await page.locator('.cm-editor').first().evaluate(outline)).toBe('none');
    expect(await page.locator('.cm-content').first().evaluate(outline)).toBe('none');
    // The caret (CodeMirror draws its own) is in the focus color, so where focus is shows.
    const caret = await page
      .locator('.cm-cursor-primary')
      .first()
      .evaluate((el) => getComputedStyle(el).borderLeftColor);
    const focus = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--focus)';
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    expect(caret).toBe(focus);
  });
});

// The Inspector's header, after review: the arrow keys follow the row as drawn, tools go icon-only
// before they fold, Stats' contents are on its page, and More counts the problems it hides.
test.describe("the Inspector's header", () => {
  test.skip(({ isMobile }) => !!isMobile, 'the Inspector is on a wide screen');

  test('the arrow keys go through every tab in order after a Markdown document, then a script', async ({
    page,
  }) => {
    await start(page);
    // The row is drawn again for each kind: Preview and Stats, then the script's five.
    await runCommand(page, 'Open sample: Markdown');
    const row = page.getByRole('tablist', { name: 'Inspector' }).getByRole('tab');
    await expect(row).toHaveText(['Preview', 'Stats']);
    await runCommand(page, 'Open sample: Screenplay');
    const names = ['Script', 'Outline', 'Cards', 'Stats', 'Scaffold'];
    await expect(row).toHaveText(names);
    await row.first().focus();
    for (const name of [...names.slice(1), names[0]]) {
      await page.keyboard.press('ArrowRight');
      await expect(row.filter({ hasText: name })).toBeFocused();
    }
    for (const name of [...names].reverse()) {
      await page.keyboard.press('ArrowLeft');
      await expect(row.filter({ hasText: name })).toBeFocused();
    }
    await page.keyboard.press('End');
    await expect(row.last()).toBeFocused();
    await page.keyboard.press('Home');
    await expect(row.first()).toBeFocused();
  });

  test('at 1280, a tool with an icon goes icon-only before anything folds', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await start(page);
    const tools = page.locator('#inspector-tools');
    const changes = tools.getByRole('button', { name: 'Changes', exact: true });
    // One click away, in the header: its label hidden, still its name, and its tooltip.
    await expect(changes).toBeVisible();
    await expect(tools).toHaveClass(/\bcompact\b/);
    await expect(changes.locator('.tool-label')).toBeHidden();
    await expect(changes.locator('.tool-icon')).toBeVisible();
    await changes.hover();
    await expect(page.getByRole('tooltip').filter({ hasText: 'Changes' })).toBeVisible();
    await expect(tools.getByRole('button', { name: 'Fit width' })).toBeVisible();
    // Wider, the labels come back.
    await page.setViewportSize({ width: 1600, height: 800 });
    await expect(tools).not.toHaveClass(/\bcompact\b/);
    await expect(changes.locator('.tool-label')).toBeVisible();
  });

  // The header goes icon-only when its tools don't fit, and gets its labels back when it sees them
  // get narrower. A tool that was there for a moment (one script's tools while another's are
  // drawn) could make it go icon-only and be gone again before the header had noted how wide the
  // icon-only tools were: it then saw nothing get narrower, and stayed icon-only with room to
  // spare (the test below, now and then, on a slow runner). Here the moment is made to order.
  test('the labels come back when what crowded the header is gone at once', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await start(page);
    await newScreenplay(page);
    const tools = page.locator('#inspector-tools');
    const changes = tools.getByRole('button', { name: 'Changes', exact: true });
    await expect(changes.locator('.tool-label')).toBeVisible();
    await page.evaluate(() => {
      const box = document.querySelector('#inspector-tools') as HTMLElement;
      const extra = document.createElement('span');
      extra.style.cssText = 'display:inline-block;flex:none;width:900px;height:1px';
      (window as unknown as { __wentCompact: boolean }).__wentCompact = false;
      // Gone the moment the header goes icon-only, before it measures itself that way.
      new MutationObserver((_, observer) => {
        if (!box.classList.contains('compact')) return;
        (window as unknown as { __wentCompact: boolean }).__wentCompact = true;
        extra.remove();
        observer.disconnect();
      }).observe(box, { attributes: true, attributeFilter: ['class'] });
      box.append(extra);
    });
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { __wentCompact: boolean }).__wentCompact),
      )
      .toBe(true);
    await expect(tools).not.toHaveClass(/\bcompact\b/);
    await expect(changes.locator('.tool-label')).toBeVisible();
  });

  test('at 1440, the labels come back after a screenplay, then New stage play', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await start(page);
    await newScreenplay(page);
    await runCommand(page, 'New stage play');
    const tools = page.locator('#inspector-tools');
    const changes = tools.getByRole('button', { name: 'Changes', exact: true });
    await expect(changes).toBeVisible();
    await expect(tools).not.toHaveClass(/\bcompact\b/);
    await expect(changes.locator('.tool-label')).toBeVisible();
  });

  test('at 1280, Scaffold keeps Follow the cursor and Pages, and Fix all is one click away', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await start(page);
    await newScreenplay(page);
    await setText(page, 'INT. HALL - DAY\n\nMARGARET\nHi.\n');
    await runCommand(page, 'Show Scaffold');
    const tools = page.locator('#inspector-tools');
    await expect(tools.getByRole('button', { name: 'Follow the cursor' })).toBeVisible();
    await expect(tools.getByRole('button', { name: 'Pages' })).toBeVisible();
    // Fix all: Strict Fountain's fixable problems.
    await openSettings(page);
    await settingsDialog(page).getByRole('switch', { name: 'Strict Fountain' }).check();
    await closeSettings(page);
    await setText(page, 'INT. HALL - DAY\nShe waits.\n\nMARGARET\n(quietly,\nthen louder)\nHi.\n');
    await showView(page, 'Problems');
    await expect(tools.getByRole('button', { name: 'Fix all' })).toBeVisible();
  });

  test('at 1280, Scaffold folds its page name before Back, so Back stays one click away', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await start(page);
    await runCommand(page, 'Show Scaffold');
    const tools = page.locator('#inspector-tools');
    // The header is short of room here: something has folded into "⋯".
    const more = page.locator('[data-pane="right"]').getByRole('button', { name: 'More tools' });
    await expect(more).toBeVisible();
    // The name is what gave way: it is in the "⋯" panel, and Back isn't.
    await expect(tools.locator('.name')).toBeHidden();
    await expect(tools.getByRole('button', { name: 'Back' })).toBeVisible();
    await expect(tools.getByRole('button', { name: 'Follow the cursor' })).toBeVisible();
    await expect(tools.getByRole('button', { name: 'Pages' })).toBeVisible();
    await more.click();
    const panel = page.getByRole('group', { name: 'View tools' });
    await expect(panel.locator('.name')).toHaveText('This scene');
    await expect(panel.getByRole('button', { name: 'Back' })).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  });

  test("Stats' contents are a row at the top of its page, not in the header", async ({ page }) => {
    await start(page);
    await runCommand(page, 'Show stats');
    const stats = page.getByRole('tabpanel', { name: 'Stats', exact: true });
    const contents = stats.getByRole('navigation', { name: 'Stats sections' });
    await expect(contents).toBeVisible();
    await expect(page.locator('#inspector-tools').getByRole('navigation')).toHaveCount(0);
    await expect(contents.getByRole('link')).toHaveText([
      'Overview',
      'Characters',
      'Character by scene',
      'Pacing',
    ]);
    // Above the first section.
    const first = await stats.getByRole('heading', { name: 'Overview', level: 2 }).boundingBox();
    const row = await contents.boundingBox();
    expect((row?.y ?? 0) + (row?.height ?? 0)).toBeLessThanOrEqual(first?.y ?? 0);
    await contents.getByRole('link', { name: 'Characters' }).click();
    await expect(stats.getByRole('heading', { name: 'Characters', level: 2 })).toBeFocused();
  });

  test('with Problems under More, More shows the count, and says it', async ({ page }) => {
    await start(page);
    await newScreenplay(page);
    await setText(page, 'INT. HALL\n\nShe waits.\n\nINT. YARD\n\nHe waits.\n');
    const more = page.locator('[data-pane="right"]').getByRole('button', { name: /^More tabs/ });
    await expect(more).toHaveAccessibleName('More tabs, 2 problems');
    await expect(more.locator('[data-more-count]')).toHaveText('2');
    await setText(page, 'INT. HALL\n\nShe waits.\n');
    await expect(more).toHaveAccessibleName('More tabs, 1 problem');
    // Problems showing: its own tab has the count, and More has none.
    await showView(page, 'Problems');
    await expect(more).toHaveAccessibleName('More tabs');
    await expect(more.locator('[data-more-count]')).toHaveCount(0);
    await setText(page, 'INT. HALL - DAY\n\nShe waits.\n');
    await page.locator('#tab-right-script').click();
    await expect(more).toHaveAccessibleName('More tabs');
  });

  test("Changes' reason is its description only, never read as text twice", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 700 });
    await start(page);
    await newScreenplay(page);
    // Nothing saved or snapshotted yet: Changes says why it can't be on.
    const fold = page.getByRole('button', { name: 'More tools' });
    await fold.click();
    const panel = page.getByRole('group', { name: 'View tools' });
    const changes = panel.getByRole('button', { name: 'Changes', exact: true });
    await expect(changes).toHaveAttribute('aria-disabled', 'true');
    const id = (await changes.getAttribute('aria-describedby')) ?? '';
    expect(id).not.toBe('');
    await expect(changes).toHaveAccessibleDescription(/.+/);
    const why = (await page.locator(`[id="${id}"]`).textContent())?.trim() ?? '';
    // Both copies (the header's folded one and the panel's) keep it hidden: no text to meet.
    await expect(page.getByText(why, { exact: true })).toHaveCount(2);
    for (const copy of await page.getByText(why, { exact: true }).all()) {
      await expect(copy).toBeHidden();
    }
  });

  test('when the tools panel goes with focus in it, focus goes to the same tool in the header', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 700 });
    await start(page);
    await page.getByRole('button', { name: 'More tools' }).click();
    const panel = page.getByRole('group', { name: 'View tools' });
    await panel.getByRole('button', { name: 'Fit width' }).focus();
    await expect(panel.getByRole('button', { name: 'Fit width' })).toBeFocused();
    // Wide enough for every tool: the panel goes.
    await page.setViewportSize({ width: 1800, height: 700 });
    await expect(panel).toHaveCount(0);
    await expect(
      page.locator('#inspector-tools').getByRole('button', { name: 'Fit width' }),
    ).toBeFocused();
  });
});

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'one pane on a narrow screen');

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('tablist')).toBeVisible();
  });

  // The bottom tab bar (fresh-look design §6, Task 9): Write, Script, Outline, and More, and a phone
  // opens on Write.
  test('shows one pane with Write, Script, Outline, and More, on a phone', async ({ page }) => {
    await expect(page.getByRole('tablist')).toHaveCount(1);
    const tabs = page.getByRole('tablist', { name: 'Panes' }).getByRole('tab');
    await expect(tabs).toHaveText(['Write', 'Script', 'Outline']);
    await expect(page.getByRole('button', { name: 'More tabs' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Write' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: 'Write' })).toBeVisible();
  });

  // How far the page is wider than the screen at `width`. It loads at that
  // width, as a phone would, and waits for images and fonts, so the logo has
  // settled. In mobile emulation the layout viewport (innerWidth) grows to fit
  // whatever overflows, so measure against the root's client width instead.
  async function overflowAt(page: Page, width: number) {
    await page.setViewportSize({ width, height: 740 });
    await page.reload();
    await expect(page.getByRole('tablist', { name: 'Panes' })).toBeVisible();
    return page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)));
      return document.documentElement.scrollWidth - document.documentElement.clientWidth;
    });
  }

  test('keeps More on a 375px screen, with the Problems count on it and a view from More on the bar', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.reload();
    // Twelve headings with no time of day: a count of two digits, on More, which holds Problems.
    const scenes = Array.from({ length: 12 }, (_, i) => `INT. ROOM ${i + 1}\n\nWaiting.\n`);
    await setText(page, scenes.join('\n'));
    const more = page.getByRole('button', { name: /^More tabs, \d\d problems$/ });
    await expect(more).toBeVisible();
    await expect(more.locator('[data-more-count]')).toHaveText(/^\d\d$/);
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    const box = await more.boundingBox();
    expect(box).not.toBeNull();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
    // A view from More is on the bar while it shows, and More still fits.
    await runCommand(page, 'Show Cards');
    await expect(page.getByRole('tab', { name: 'Cards' })).toHaveAttribute('aria-selected', 'true');
    const filled = await more.boundingBox();
    expect((filled?.x ?? 0) + (filled?.width ?? 0)).toBeLessThanOrEqual(width);
  });

  test('fits a 360px screen without horizontal scrolling', async ({ page }) => {
    expect(await overflowAt(page, 360)).toBeLessThanOrEqual(0);
  });

  test('fits a 320px screen without horizontal scrolling, as WCAG reflow requires', async ({
    page,
  }) => {
    expect(await overflowAt(page, 320)).toBeLessThanOrEqual(0);
  });

  test('gives every toolbar button at least a 24px target on a phone', async ({ page }) => {
    const small: string[] = [];
    for (const button of await page.getByRole('banner').getByRole('button').all()) {
      const box = await button.boundingBox();
      if (!box || box.width < 24 || box.height < 24) {
        small.push(
          `${(await button.getAttribute('aria-label')) ?? (await button.textContent())}: ${box?.width}x${box?.height}`,
        );
      }
    }
    expect(small).toEqual([]);
  });

  test('sizes the search and theme buttons like the action icons', async ({ page }) => {
    const banner = page.getByRole('banner');
    const size = async (target: Locator) => {
      const box = await target.boundingBox();
      if (!box) throw new Error('a toolbar button is missing');
      return `${Math.round(box.width)}x${Math.round(box.height)}`;
    };
    const open = await size(banner.getByRole('button', { name: 'File', exact: true }));
    expect(await size(banner.getByRole('button', { name: /^Go to scene or command/ }))).toBe(open);
    // The theme, or More actions where a full phone bar folded it (Task 9).
    const theme = banner
      .getByRole('button', { name: /^Switch to (light|dark) theme$/ })
      .or(banner.getByRole('button', { name: 'More actions', exact: true }))
      .first();
    expect(await size(theme)).toBe(open);
  });

  test('has no accessibility violations on a phone', async ({ page }) => {
    expect(await violations(page)).toEqual([]);
  });
});

// The tab row. Below 1024px the bottom tab bar (fresh-look design §6, Task 9): Write, Script, and
// Outline, then More with Cards, Stats, Scaffold, Notes, Problems, the modules' tabs, and History.
// On a wide screen the Inspector's (fresh-look design §3.3, Call 14): Script, Outline, Cards, Stats,
// Scaffold, then More with Notes, Problems, and the modules' tabs. Either way a tab from More shows
// after the row while it is the one showing.
test.describe('the tab row', () => {
  /** Turns sample modules on in Settings. */
  async function turnOn(page: Page, names: string[]) {
    await openSettings(page);
    for (const name of names) {
      const toggle = settingsDialog(page).getByRole('switch', { name, exact: true });
      await toggle.click();
      await expect(toggle).toBeChecked();
    }
    await closeSettings(page);
  }
  /** The pane with the tabs: the Inspector, or a phone's one pane. */
  const tabsPane = (page: Page) => page.locator('[data-pane]').last();
  const row = (page: Page) => tabsPane(page).getByRole('tablist');
  const more = (page: Page) => tabsPane(page).getByRole('button', { name: 'More tabs' });
  const menu = (page: Page) => page.getByRole('menu', { name: 'More tabs' });

  test("shows the row's tabs, then More", async ({ page, isMobile }) => {
    await start(page);
    await expect(page.getByRole('tablist')).toHaveCount(1);
    await expect(row(page).getByRole('tab')).toHaveText(
      isMobile
        ? ['Write', 'Script', 'Outline']
        : ['Script', 'Outline', 'Cards', 'Stats', 'Scaffold'],
    );
    // The rest wait under More until one is chosen (controller ruling 4).
    await expect(page.getByRole('button', { name: 'More tabs' })).toHaveCount(1);
  });

  test('chooses a module tab from More, which shows after the row while it is chosen', async ({
    page,
    isMobile,
  }) => {
    await start(page);
    await turnOn(page, ['Scene list', 'Cast']);
    const tabs = row(page).getByRole('tab');
    const own = isMobile
      ? [/^Write/, /^Script/, /^Outline/]
      : [/^Script/, /^Outline/, /^Cards/, /^Stats/, /^Scaffold/];
    // No tab holds the slot until one is chosen; the others, then the modules' tabs, are in More.
    await expect(tabs).toHaveText(own);
    await more(page).click();
    await expect(more(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(menu(page).getByRole('menuitem')).toHaveText(
      isMobile
        ? [
            'Cards',
            'Stats',
            'Scaffold',
            // The sample's open notes are counted in Notes' name.
            /^Notes, \d+ open$/,
            'Production',
            /^Problems(, \d+)?$/,
            /^(Scenes|Cast)$/,
            /^(Scenes|Cast)$/,
            'History',
          ]
        : [
            /^Notes, \d+ open$/,
            'Production',
            /^Problems(, \d+)?$/,
            /^(Scenes|Cast)$/,
            /^(Scenes|Cast)$/,
          ],
    );
    await menu(page).getByRole('menuitem', { name: 'Cast' }).click();
    await expect(menu(page)).toBeHidden();
    const chosen = row(page).getByRole('tab', { name: 'Cast' });
    await expect(chosen).toHaveAttribute('aria-selected', 'true');
    await expect(chosen).toBeFocused();
    await expect(tabs).toHaveCount(own.length + 1);
    await row(page).getByRole('tab', { name: 'Outline' }).click();
    // Another chosen: it goes back under More.
    await expect(tabs).toHaveText(own);
  });

  test('More works from the keyboard, and Escape returns focus', async ({ page, isMobile }) => {
    await start(page);
    await turnOn(page, ['Scene list', 'Cast']);
    const items = menu(page).getByRole('menuitem');
    await more(page).focus();
    await page.keyboard.press('Enter');
    await expect(items.first()).toBeFocused();
    await expect(items.first()).toHaveText(isMobile ? 'Cards' : /^Notes/);
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();
    await expect(more(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(items.first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(items.nth(1)).toBeFocused();
    const name = ((await items.nth(1).textContent()) ?? '').trim().replace(/, \d+( open)?$/, '');
    await page.keyboard.press('Enter');
    await expect(row(page).getByRole('tab', { name: new RegExp(`^${name}`) })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  test("a Markdown document's Inspector row is Preview and Stats", async ({ page, isMobile }) => {
    test.skip(isMobile, 'the Inspector is on a wide screen');
    await start(page);
    await runCommand(page, 'Open sample: Markdown');
    await expect(row(page).getByRole('tab')).toHaveText(['Preview', 'Stats']);
    await more(page).click();
    await expect(menu(page).getByRole('menuitem')).toHaveText([/^Problems/]);
    await page.keyboard.press('Escape');
  });
});
