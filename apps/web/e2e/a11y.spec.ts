import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, expect, type Locator, type Page, test } from './fixtures';
import { removePickers } from './fs-stub';
import {
  chooseExport,
  chooseTab,
  closeSettings,
  consentDialog,
  editor,
  fixtureSwitch,
  openCountsPanel,
  openSettings,
  palette,
  paletteInput,
  pressToolbarButton,
  runCommand,
  setText,
  settingsDialog,
  settled,
  showSource,
  start,
  takeSaveName,
  viewTool,
} from './modules';

// The accessibility suite (Phase 1 design §1 item 5, §16; Plan 5 Task 9): axe on every major state,
// in both themes, in every project (so at desktop and at phone width), and the accessibility tree a
// screen reader reads: the landmarks, the Script region's headings, the controls' labels, and what
// the live regions say. The states other specs already check with axe (the palette, the Scripts
// menu, the drop zone, the changed-file bar, the recovery warnings, the tabs' guard, a save) stay
// there; this file has the rest. The keyboard-only journey is keyboard.spec.ts.

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function violations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(', ')}`);
}

/**
 * Expects axe to find nothing, naming the state in the failure. A fade that is still running (focus
 * mode's, a dialog's) is waited out first: axe measures the colors on the screen, and halfway through
 * a fade they are the fade's, not the state's.
 */
async function clean(page: Page, state: string) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Number.POSITIVE_INFINITY)
        // The editor's cursor blink is one round while the editor is out of focus and endless in
        // it, so one caught as focus arrives (a dialog gives the editor focus as it closes) never ends.
        .filter((a) => !(a instanceof CSSAnimation && a.animationName.startsWith('cm-blink')))
        .map((a) => a.finished.catch(() => {})),
    ),
  );
  expect(await violations(page), state).toEqual([]);
}

type Theme = 'dark' | 'light';
const THEMES: Theme[] = ['dark', 'light'];

/** Starts every page load in `theme`, the way a returning writer's choice does. */
async function useTheme(page: Page, theme: Theme) {
  await page.addInitScript((t) => localStorage.setItem('nuxt-color-mode', t), theme);
}

async function inTheme(page: Page, theme: Theme) {
  await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
}

const status = (page: Page) => page.locator('[data-tour="status"]');
const countsPanel = (page: Page) => page.getByRole('dialog', { name: 'Counts' });
const mark = (page: Page) => page.getByRole('button', { name: 'Drafter menu' });
const appMenu = (page: Page) => page.getByRole('menu', { name: 'Drafter menu' });
const openButton = (page: Page) => page.getByRole('button', { name: 'File', exact: true });
const scriptsMenu = (page: Page) => page.getByRole('group', { name: 'Scripts', exact: true });
const elementBar = (page: Page) => page.getByRole('toolbar', { name: 'Element bar' });
const problemsList = (page: Page) => page.getByRole('tabpanel', { name: /^Problems/ });
const wide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

/** Shows a tab ("Script", "Problems", "Preview") where it isn't already showing. */
async function showTab(page: Page, name: string) {
  const panel = page.getByRole('tabpanel', { name: new RegExp(`^${name}`) });
  if (!(await panel.isVisible())) {
    const tab = page.getByRole('tab', { name: new RegExp(`^${name}`) }).first();
    if ((await tab.count()) > 0) await tab.click();
    else {
      // The Inspector keeps Problems under More (fresh-look design §3.3).
      await page.getByRole('button', { name: 'More tabs' }).click();
      await page
        .getByRole('menu', { name: 'More tabs' })
        .getByRole('menuitem', { name: new RegExp(`^${name}`) })
        .click();
    }
  }
  await expect(panel).toBeVisible();
}

/** Runs a palette command by its title. */
async function command(page: Page, title: string) {
  await page.keyboard.press('ControlOrMeta+k');
  await expect(palette(page)).toBeVisible();
  await paletteInput(page).fill(title);
  await palette(page).getByRole('option', { name: title, exact: true }).click();
  await expect(palette(page)).toBeHidden();
}

async function newFromMenu(page: Page, name: string) {
  await openButton(page).click();
  await scriptsMenu(page).getByRole('button', { name }).click();
  await expect(scriptsMenu(page)).toBeHidden();
}

/** Turns a module on in Settings (with its question, if it asks one) and closes Settings. */
async function turnOnModule(page: Page, name: string) {
  await openSettings(page);
  await settingsDialog(page).getByRole('switch', { name, exact: true }).click();
  await expect(settingsDialog(page).getByRole('switch', { name, exact: true })).toBeChecked();
  await closeSettings(page);
}

const PROBLEM = "INT. HALL - DAY\n\nANN\nHello.\n\nANN (CONT'D)\nStill here.\n";

for (const theme of THEMES) {
  test.describe(`every state in the ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await useTheme(page, theme);
      await start(page);
      await inTheme(page, theme);
    });

    test(`has no accessibility violations while editing a screenplay (${theme})`, async ({
      page,
    }) => {
      await showSource(page);
      await expect(elementBar(page)).toBeVisible();
      await clean(page, 'the sample, in the Source');
      await showTab(page, 'Script');
      await expect(page.locator('[data-page]').first()).toBeVisible();
      await clean(page, 'the sample, in the Script');
    });

    test(`has no accessibility violations while editing a stage play (${theme})`, async ({
      page,
    }) => {
      await newFromMenu(page, 'New stage play');
      await expect(status(page)).toContainText('Stage play');
      await setText(page, 'ACT ONE\n\n= SCENE ONE\n\nA bare stage.\n\n@ANN\nHello?\n');
      await clean(page, 'a stage play, in the Source');
      await showTab(page, 'Script');
      await clean(page, 'a stage play, in the Script');
    });

    test(`has no accessibility violations while editing Markdown (${theme})`, async ({ page }) => {
      await newFromMenu(page, 'New Markdown document');
      await expect(editor(page)).toContainText('# Untitled');
      await expect(page.getByRole('toolbar', { name: 'Markdown bar' })).toBeVisible();
      await setText(
        page,
        '# Notes\n\nSome *words* and a [link](https://example.com).[^1]\n\n- one\n\n[^1]: A footnote.\n',
      );
      await clean(page, 'a Markdown document, in the Source');
      await showTab(page, 'Preview');
      await expect(page.getByRole('article', { name: 'Preview' })).toContainText('Some words');
      // Its footnote's reference and the notes at the end are checked too.
      await expect(page.getByRole('region', { name: 'Notes' })).toContainText('A footnote.');
      await clean(page, 'a Markdown document, in the Preview');
      // Its Export menu, whose Export options… offers only Let Drafter reopen this file; or, where a full phone
      // bar folded Export into More actions (Task 9), that menu's Export submenu.
      await settled(page);
      const exportButton = page.getByRole('button', { name: 'Export', exact: true });
      if (await exportButton.isVisible()) {
        await exportButton.click();
        await expect(
          page
            .getByRole('group', { name: 'Export' })
            .getByRole('button', { name: 'Export options…' }),
        ).not.toHaveAttribute('aria-disabled');
      } else {
        await page.getByRole('button', { name: 'More actions', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Export', exact: true }).focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByRole('menuitem', { name: /^Export as PDF/ })).toBeVisible();
      }
      await clean(page, 'a Markdown document’s Export menu');
    });

    test(`has no accessibility violations with the element bar's menus open (${theme})`, async ({
      page,
    }) => {
      await showSource(page);
      // Side by side, the bar shows while focus is in the editor's pane.
      await editor(page).focus();
      await elementBar(page).getByRole('button', { name: 'More elements' }).click();
      await expect(page.getByRole('menu')).toBeVisible();
      await clean(page, "the element bar's More menu");
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toBeHidden();
      // A phone's bar has its own options menu (side by side, they are in More).
      const options = elementBar(page).getByRole('button', { name: 'Element bar options' });
      if ((await options.count()) > 0) {
        await options.click();
        await expect(page.getByRole('menu')).toBeVisible();
        await clean(page, "the element bar's options menu");
        await page.keyboard.press('Escape');
      }
      // A button that does nothing says why, in the bar's toast.
      await setText(page, 'MARGARET\n');
      await elementBar(page).getByRole('button', { name: 'Dialogue', exact: true }).click();
      await expect(page.getByRole('status').filter({ hasText: 'already dialogue' })).toBeVisible();
      await clean(page, "the element bar's notice");
    });

    test(`has no accessibility violations with Problems showing (${theme})`, async ({ page }) => {
      await setText(page, PROBLEM);
      await showTab(page, 'Problems');
      await expect(
        problemsList(page).getByRole('button', { name: "Remove (CONT'D)" }),
      ).toBeVisible();
      await clean(page, 'the Problems list');
      // And its empty state, centred with its check.
      await setText(page, 'INT. HALL - DAY\n\nShe waits.\n');
      await showTab(page, 'Problems');
      await expect(problemsList(page)).toContainText('No script problems found.');
      await clean(page, 'Problems with none');
    });

    test(`has no accessibility violations in focus mode, with typewriter scrolling and a sprint (${theme})`, async ({
      page,
    }) => {
      // Typewriter scrolling, from Settings.
      await openSettings(page);
      await settingsDialog(page).getByRole('switch', { name: 'Typewriter scrolling' }).check();
      await closeSettings(page);
      await showSource(page);
      await clean(page, 'typewriter scrolling');

      // A sprint, from the Counts panel.
      await openCountsPanel(page);
      await expect(countsPanel(page)).toBeVisible();
      await clean(page, 'the Counts panel');
      await countsPanel(page).getByRole('button', { name: '15 minutes', exact: true }).click();
      await expect(countsPanel(page)).toBeHidden();
      await expect(status(page).locator('[data-sprint]')).toBeVisible();
      await clean(page, 'a sprint in the status bar');

      // Focus mode, with the sprint in its marker.
      await pressToolbarButton(page, 'Focus');
      await expect(page.getByRole('group', { name: 'Focus mode' })).toBeVisible();
      await clean(page, 'focus mode');
    });

    test(`has no accessibility violations in the Stats tab: Overview and Characters (${theme})`, async ({
      page,
    }) => {
      await openCountsPanel(page);
      await countsPanel(page).getByRole('button', { name: 'Stats…' }).click();
      const stats = page.getByRole('tabpanel', { name: 'Stats', exact: true });
      await expect(stats).toBeVisible();
      await expect(stats.getByRole('heading', { name: 'Overview', level: 2 })).toBeFocused();
      await expect(stats.getByRole('table', { name: /^Characters/ })).toBeVisible();
      await clean(page, 'the Stats tab, Overview and Characters');
      // An explanation open behind its (i) button.
      await stats.getByRole('button', { name: 'About the Characters table' }).click();
      await expect(stats.getByText(/Scenes counts every scene/)).toBeVisible();
      await clean(page, 'the Stats tab, an explanation open');
      await page.keyboard.press('Escape');
      // Scrolled to Characters, by its link.
      await (
        await viewTool(
          page,
          page
            .getByRole('navigation', { name: 'Stats sections' })
            .getByRole('link', { name: 'Characters' }),
        )
      ).click();
      await expect(stats.getByRole('heading', { name: 'Characters', level: 2 })).toBeFocused();
      await clean(page, 'the Stats tab at Characters');
    });

    test(`has no accessibility violations in the Stats tab: the grid and List (${theme})`, async ({
      page,
    }) => {
      await openCountsPanel(page);
      await countsPanel(page).getByRole('button', { name: 'Stats…' }).click();
      const stats = page.getByRole('tabpanel', { name: 'Stats', exact: true });
      await (
        await viewTool(
          page,
          page
            .getByRole('navigation', { name: 'Stats sections' })
            .getByRole('link', { name: 'Character by scene' }),
        )
      ).click();
      const grid = stats.getByRole('grid', { name: 'Character by scene' });
      await expect(grid).toBeVisible();
      // A cell with focus, so its ring is checked too: the grid's Tab stop comes after List.
      await stats.getByRole('button', { name: 'List', exact: true }).focus();
      await page.keyboard.press('Tab');
      await expect(grid.getByRole('gridcell').first()).toBeFocused();
      await clean(page, 'the Stats tab at Character by scene');
      await stats.getByRole('button', { name: 'List', exact: true }).click();
      await expect(stats.getByRole('list', { name: 'Character by scene' })).toBeVisible();
      await clean(page, 'the Stats tab at Character by scene, as a List');
    });

    test(`has no accessibility violations in Scaffold: the scene page (${theme})`, async ({
      page,
    }) => {
      // Two keepers and a visitor, written for this test: a speaker, a silent one, a first seen.
      await setText(
        page,
        'INT. LAMP ROOM - NIGHT\n\nWREN trims the wick. A visitor, ODO, waits.\n\nWREN\nYou came up all those stairs?\n\nEXT. GALLERY - DAWN\n\nODO\nShips.\n',
      );
      await editor(page).locator('.cm-line', { hasText: 'You came up' }).click();
      await runCommand(page, 'Show Scaffold');
      const scaffold = page.getByRole('tabpanel', { name: 'Scaffold', exact: true });
      const heading = scaffold.getByRole('heading', { level: 2 });
      await expect(heading).toHaveText('Scene 1 · INT. LAMP ROOM - NIGHT');
      await expect(heading).toBeFocused();
      await expect(scaffold.getByRole('table', { name: 'In this scene (2)' })).toBeVisible();
      await expect(scaffold.getByText('First seen here: WREN, ODO.')).toBeVisible();
      await clean(page, 'Scaffold, the scene page');
      // Follow the cursor off (pressed, then not), and Go to with focus.
      const follow = await viewTool(
        page,
        page.getByRole('button', { name: 'Follow the cursor', exact: true }),
      );
      await follow.click();
      await expect(follow).toHaveAttribute('aria-pressed', 'false');
      await scaffold.getByRole('button', { name: 'Go to scene 1' }).focus();
      await clean(page, 'Scaffold, the scene page, not following');
    });

    test(`has no accessibility violations in Scaffold: a character page, a location page, Cast, and Places (${theme})`, async ({
      page,
    }) => {
      // Two keepers and a visitor, written for this test, across a lamp room and its gallery.
      await setText(
        page,
        'INT. LAMP ROOM - NIGHT\n\nWREN trims the wick. A visitor, ODO, waits.\n\nWREN\n(quietly)\nYou came up all those stairs?\n\nEXT. GALLERY - DAWN\n\nODO\nShips.\n\nWREN\nNone today.\n',
      );
      await editor(page).locator('.cm-line', { hasText: 'You came up' }).click();
      await runCommand(page, 'Show Scaffold');
      const scaffold = page.getByRole('tabpanel', { name: 'Scaffold', exact: true });
      const heading = scaffold.getByRole('heading', { level: 2 });
      await expect(heading).toHaveText('Scene 1 · INT. LAMP ROOM - NIGHT');
      // A character's page, its lines shown.
      await scaffold.getByRole('link', { name: 'WREN', exact: true }).click();
      await expect(heading).toHaveText('WREN');
      await expect(scaffold.getByRole('table', { name: 'Scenes (2)' })).toBeVisible();
      await expect(scaffold.getByRole('heading', { name: 'Lines (2)' })).toBeVisible();
      await clean(page, 'Scaffold, a character page');
      // A location's page.
      await scaffold.getByRole('link', { name: 'LAMP ROOM', exact: true }).click();
      await expect(heading).toHaveText('LAMP ROOM');
      await expect(scaffold.getByRole('table', { name: 'Who appears here (2)' })).toBeVisible();
      await clean(page, 'Scaffold, a location page');
      // Cast, filtered.
      await runCommand(page, 'Show the cast');
      await expect(heading).toHaveText('Cast');
      await expect(scaffold.getByRole('table', { name: /^Characters/ })).toBeVisible();
      await clean(page, 'Scaffold, Cast');
      await scaffold.getByRole('searchbox', { name: 'Filter the cast' }).fill('od');
      await expect(scaffold.getByRole('status')).toHaveText('1 of 2 shown.');
      await clean(page, 'Scaffold, Cast filtered');
      // Places, and its menu open.
      await runCommand(page, 'Show the places');
      await expect(heading).toHaveText('Places');
      await expect(scaffold.getByRole('table', { name: /^Locations/ })).toBeVisible();
      await clean(page, 'Scaffold, Places');
      await (
        await viewTool(page, page.getByRole('button', { name: 'Pages', exact: true }))
      ).click();
      await expect(page.getByRole('menuitem', { name: 'Cast', exact: true })).toBeVisible();
      await clean(page, 'Scaffold, its Pages menu');
      await page.keyboard.press('Escape');
      // A page whose character has gone.
      await (await viewTool(page, page.getByRole('button', { name: 'Back', exact: true }))).click();
      await scaffold.getByRole('searchbox', { name: 'Filter the cast' }).fill('');
      await scaffold.getByRole('link', { name: 'ODO', exact: true }).click();
      await expect(heading).toHaveText('ODO');
      await setText(page, 'INT. LAMP ROOM - NIGHT\n\nWREN\nAlone again.\n');
      await runCommand(page, 'Show Scaffold');
      await (await viewTool(page, page.getByRole('button', { name: 'Back', exact: true }))).click();
      await expect(scaffold.getByText('No longer in the script.')).toBeVisible();
      await clean(page, 'Scaffold, a character no longer in the script');
    });

    test(`has no accessibility violations in the Export options dialog (${theme})`, async ({
      page,
    }) => {
      // At 320px a script's bar folds Export into More actions, so the palette opens it there.
      const exportButton = page.getByRole('button', { name: 'Export', exact: true });
      if (await exportButton.isVisible()) {
        await exportButton.click();
        await page
          .getByRole('group', { name: 'Export' })
          .getByRole('button', { name: 'Export options…' })
          .click();
      } else {
        await runCommand(page, 'Export options…');
      }
      const options = page.getByRole('dialog', { name: 'Export options' });
      await expect(options).toBeVisible();
      await expect(options.getByRole('group', { name: 'Title page' })).toBeVisible();
      await expect(
        options.getByRole('group', {
          name: 'Include notes (Markdown, HTML, EPUB, and Final Draft)',
        }),
      ).toBeVisible();
      await clean(page, 'the Export options dialog');
    });

    test(`has no accessibility violations in Report a problem and Suggest an idea (${theme})`, async ({
      page,
    }) => {
      await command(page, 'Report a problem…');
      const report = page.getByRole('dialog', { name: 'Report a problem' });
      await expect(report).toBeVisible();
      await report.getByRole('textbox', { name: 'Title' }).fill('Export & #1');
      await report.getByRole('textbox', { name: 'What happened' }).fill('x'.repeat(9000));
      await expect(report.locator('[data-report-trimmed]')).toBeVisible();
      await report.getByRole('button', { name: 'Copy address' }).click();
      await clean(page, 'Report a problem, trimmed');
      await report
        .getByRole('group', { name: 'Kind' })
        .getByRole('button', { name: 'Idea' })
        .click();
      await expect(page.getByRole('dialog', { name: 'Suggest an idea' })).toBeVisible();
      await clean(page, 'Suggest an idea');
      await page.context().setOffline(true);
      await expect(page.locator('[data-report-offline]')).toBeVisible();
      await clean(page, 'Suggest an idea, offline');
      await page.context().setOffline(false);
    });

    test(`has no accessibility violations in a Markdown document's Export options dialog (${theme})`, async ({
      page,
    }) => {
      await runCommand(page, 'Sample script: Markdown');
      await expect(page.locator('.cm-content')).toContainText('# Sample: Markdown');
      await page.getByRole('button', { name: 'Export', exact: true }).click();
      await page
        .getByRole('group', { name: 'Export' })
        .getByRole('button', { name: 'Export options…' })
        .click();
      const options = page.getByRole('dialog', { name: 'Export options' });
      await expect(options).toBeVisible();
      await expect(
        options.getByRole('checkbox', {
          name: 'Let Drafter reopen this file (includes the full script, notes and all)',
        }),
      ).toBeEnabled();
      await clean(page, 'a Markdown document’s Export options dialog');
    });

    test(`has no accessibility violations in Settings and its modules (${theme})`, async ({
      page,
    }) => {
      await openSettings(page);
      await expect(settingsDialog(page).getByRole('region', { name: 'Modules' })).toBeVisible();
      await clean(page, 'Settings');
      await fixtureSwitch(page).click();
      await expect(consentDialog(page)).toBeVisible();
      await clean(page, "a module's question about the network");
      await consentDialog(page).getByRole('button', { name: 'Turn on' }).click();
      await expect(fixtureSwitch(page)).toBeChecked();
      await clean(page, 'Settings with a module on');
      await closeSettings(page);
      // The module's button, and its tab.
      await pressToolbarButton(page, 'Count scenes');
      await chooseTab(page, 'Fixture');
      await expect(page.getByRole('tabpanel', { name: 'Fixture' })).toBeVisible();
      await clean(page, "a module's button and tab");
    });

    test(`has no accessibility violations with a sample module's question open (${theme})`, async ({
      page,
    }) => {
      await setText(page, 'INT. HALL - DAY\n\nRain. [[check the rain]]\n');
      await turnOnModule(page, 'Notes');
      const question = page.getByRole('dialog', { name: 'Notes', exact: true });
      await expect(async () => {
        if (await palette(page).isVisible()) await page.keyboard.press('Escape');
        await command(page, 'Notes: remove all notes').catch(() => {});
        await expect(question).toBeVisible({ timeout: 2000 });
      }).toPass();
      await clean(page, "the Notes module's question");
    });

    test(`has no accessibility violations with each menu open (${theme})`, async ({ page }) => {
      await mark(page).click();
      await expect(appMenu(page)).toBeVisible();
      await clean(page, 'the app menu');
      await page.keyboard.press('Escape');
      await expect(appMenu(page)).toBeHidden();

      // Help, its own menu in the top bar (fresh-look Task 3b).
      await page.getByRole('banner').getByRole('button', { name: 'Help' }).click();
      await expect(page.getByRole('menu', { name: 'Help' })).toBeVisible();
      await clean(page, 'the Help menu');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu', { name: 'Help' })).toBeHidden();

      // At 320px a script's bar folds Export into More actions: that menu, and its Export submenu.
      const exportButton = page.getByRole('button', { name: 'Export', exact: true });
      if (await exportButton.isVisible()) {
        await exportButton.click();
        await expect(page.getByRole('group', { name: 'Export' })).toBeVisible();
        await clean(page, 'the Export menu');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('group', { name: 'Export' })).toBeHidden();
      } else {
        await page.getByRole('button', { name: 'More actions', exact: true }).click();
        const more = page.getByRole('menu', { name: 'More actions' });
        await expect(more).toBeVisible();
        await page.getByRole('menuitem', { name: 'Export', exact: true }).focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByRole('menuitem', { name: /^Export as PDF/ })).toBeVisible();
        await clean(page, 'More actions and its Export submenu');
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await expect(more).toBeHidden();
      }

      if (wide(page)) {
        // The template chip, in the status bar; a phone has it in the app menu.
        await page.getByRole('button', { name: /^Template:/ }).click();
        await expect(page.getByRole('menu')).toBeVisible();
        await clean(page, 'the template menu');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu')).toBeHidden();

        // The sample chip's menu, the sample bar of old.
        await page.getByRole('button', { name: 'Sample: start your own' }).click();
        await expect(page.getByRole('menu')).toBeVisible();
        await clean(page, "the sample chip's menu");
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu')).toBeHidden();
      }

      const more = page
        .getByRole('region', { name: 'Sample' })
        .getByRole('button', { name: 'Sample: start your own' });
      if (await more.isVisible()) {
        await more.click();
        await expect(page.getByRole('menu')).toBeVisible();
        await clean(page, "the sample bar's menu");
        await page.keyboard.press('Escape');
      }
    });

    test(`has no accessibility violations with each question open (${theme})`, async ({ page }) => {
      // Making a screenplay a Markdown document asks first.
      await newFromMenu(page, 'New screenplay');
      await page.keyboard.press('ControlOrMeta+k');
      await paletteInput(page).fill('Document: Markdown (plain text)');
      await palette(page)
        .getByRole('option', { name: 'Document: Markdown (plain text)', exact: true })
        .click();
      const toMarkdown = page.getByRole('dialog', { name: 'Make this a Markdown document?' });
      await expect(toMarkdown).toBeVisible();
      await clean(page, 'the question before Markdown');
      await toMarkdown.getByRole('button', { name: 'Cancel' }).click();
      await expect(toMarkdown).toBeHidden();

      // Removing a script from this browser asks first.
      await openButton(page).click();
      await scriptsMenu(page)
        .locator('li', { hasText: 'Untitled Screenplay' })
        .getByRole('button', { name: 'Remove from this browser' })
        .click();
      const remove = page.getByRole('dialog', { name: /Remove “Untitled Screenplay”/ });
      await expect(remove).toBeVisible();
      await clean(page, 'the question before removing');
    });
  });

  test.describe(`Classic Mode in the ${theme} theme`, () => {
    const NAMED = 'INT. DINER - DAY\n\nThe lights hum. [[A note.]]\n\nJUNE\nStill open?';

    test.beforeEach(async ({ page }) => {
      await useTheme(page, theme);
      await start(page);
      await inTheme(page, theme);
      await setText(page, NAMED);
      if (wide(page)) {
        await page
          .getByRole('group', { name: 'Writing mode' })
          .getByRole('button', { name: 'Classic' })
          .click();
      } else {
        await page.getByRole('button', { name: /^Writing mode: Fountain\./ }).click();
      }
      await expect(editor(page)).toHaveAttribute('aria-label', 'Source, Classic Mode');
    });

    test(`has no accessibility violations in Classic Mode with the list, the chooser, and the hint open (${theme})`, async ({
      page,
    }, info) => {
      const hint = page.locator('[data-classic-hint]');
      await expect(hint).toBeVisible();
      await clean(page, 'Classic Mode, with its hint');
      await hint.getByRole('button', { name: 'Got it' }).click();
      await showSource(page);
      await editor(page).focus();
      // At the end of the speech: Enter is a pending Character, and Enter again the chooser.
      await page.keyboard.press('ControlOrMeta+End');
      await page.keyboard.press('Enter');
      await expect(editor(page)).toContainText('Still open?');
      if (info.project.name === 'phone') await page.waitForTimeout(100);
      await page.keyboard.press('Enter');
      const chooser = page.getByRole('listbox', { name: 'Choose an element' });
      await expect(chooser).toBeVisible();
      await clean(page, 'Classic Mode, with the chooser');
      await page.keyboard.press('Escape');
      await expect(chooser).toBeHidden();
      // The pending Character's list of names.
      await page.keyboard.type('JU');
      await expect(page.locator('.cm-tooltip-autocomplete')).toBeVisible();
      await clean(page, 'Classic Mode, with the list of names');
    });

    test(`holds the contrast of a note and muted text on the current line, and of the key line, in Classic Mode (${theme})`, async ({
      page,
    }) => {
      const hint = page.locator('[data-classic-hint]');
      if (await hint.isVisible()) await hint.getByRole('button', { name: 'Got it' }).click();
      await showSource(page);
      await editor(page).focus();
      await page.keyboard.press('ControlOrMeta+End');
      // Worked out from the tokens as drawn: `--current-line` is a tint over the editor's ground.
      const ratios = await page.evaluate(() => {
        const rgb = (value: string) => {
          const n = value.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 1];
          return { r: n[0] ?? 0, g: n[1] ?? 0, b: n[2] ?? 0, a: n[3] ?? 1 };
        };
        const resolve = (token: string, property: 'color' | 'backgroundColor') => {
          const probe = document.createElement('span');
          probe.style[property] = `var(${token})`;
          document.querySelector('.cm-editor')?.append(probe);
          const value = getComputedStyle(probe)[property];
          probe.remove();
          return rgb(value);
        };
        const over = (top: ReturnType<typeof rgb>, under: ReturnType<typeof rgb>) => ({
          r: top.r * top.a + under.r * (1 - top.a),
          g: top.g * top.a + under.g * (1 - top.a),
          b: top.b * top.a + under.b * (1 - top.a),
          a: 1,
        });
        const luminance = ({ r, g, b }: ReturnType<typeof rgb>) => {
          const [R, G, B] = [r, g, b].map((c) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * (R ?? 0) + 0.7152 * (G ?? 0) + 0.0722 * (B ?? 0);
        };
        const ratio = (a: ReturnType<typeof rgb>, b: ReturnType<typeof rgb>) => {
          const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
          return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
        };
        const ground = over(
          resolve('--current-line', 'backgroundColor'),
          resolve('--bg', 'backgroundColor'),
        );
        const rule = document.querySelector('.cm-c-note-rule');
        const keys = document.querySelector('[data-item="keys"]');
        const groundOf = (el: Element) => {
          for (let node: Element | null = el; node; node = node.parentElement) {
            const bg = rgb(getComputedStyle(node).backgroundColor);
            if (bg.a > 0) return bg;
          }
          return rgb('rgb(255, 255, 255)');
        };
        return {
          note: ratio(resolve('--note', 'color'), ground),
          muted: ratio(resolve('--muted', 'color'), ground),
          rule: rule ? ratio(rgb(getComputedStyle(rule).borderLeftColor), ground) : null,
          keys: keys ? ratio(rgb(getComputedStyle(keys).color), groundOf(keys)) : null,
        };
      });
      expect(ratios.note, '--note on --current-line').toBeGreaterThanOrEqual(4.5);
      expect(ratios.muted, '--muted on --current-line').toBeGreaterThanOrEqual(4.5);
      expect(ratios.rule, 'a note’s rule').not.toBeNull();
      expect(ratios.rule ?? 0, 'a note’s rule').toBeGreaterThanOrEqual(3);
      // The key line is in the status bar on a wide screen only.
      if (wide(page)) expect(ratios.keys ?? 0, 'the key line').toBeGreaterThanOrEqual(4.5);
    });
  });

  test.describe(`the first visit and the tour in the ${theme} theme`, () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test(`has no accessibility violations on the first visit and each tour step (${theme})`, async ({
      page,
    }) => {
      // Fourteen whole-page scans, one after another: ten seconds here, and just past thirty in
      // WebKit on a shared runner, where each scan took over two (the trace showed it moving at a
      // steady pace to step 9 of 11 when the limit came, not waiting on anything).
      test.slow();
      await useTheme(page, theme);
      await page.goto('/');
      const welcome = page.getByRole('alertdialog', { name: 'Welcome to Drafter' });
      await expect(welcome).toBeVisible();
      await inTheme(page, theme);
      await clean(page, 'the welcome');
      await welcome.getByRole('button', { name: 'Take the tour' }).focus();
      await page.keyboard.press('Enter');
      const intro = page.getByRole('dialog', { name: 'Fountain in 30 seconds' });
      await expect(intro).toBeVisible();
      // The welcome fades out under the intro; it is measured once it has gone (a card on
      // --raised is measured, and halfway through its fade its text is the fade's).
      await expect(welcome).toBeHidden();
      await clean(page, 'Fountain in 30 seconds');
      await page.keyboard.press('Enter');
      const step = page.locator('.tour-dialog');
      await expect(step).toBeVisible();
      // The intro card fades out over the first step; it is measured once it has gone.
      await expect(intro).toBeHidden();
      // Thirteen steps with a status bar (640px up), twelve without: Typewriter sounds points at it.
      const steps = (page.viewportSize()?.width ?? 0) >= 640 ? 13 : 12;
      for (let index = 1; index <= steps; index++) {
        await expect(step).toContainText(`${index} / ${steps}`);
        // The step's own fade has settled before it is measured.
        await expect(step).toHaveCSS('opacity', '1');
        await clean(page, `tour step ${index}`);
        await page.keyboard.press('ArrowRight');
      }
      await expect(step).toBeHidden();
      await clean(page, 'the first visit, after the tour');
    });
  });

  test.describe(`the help pages in the ${theme} theme`, () => {
    for (const path of [
      '/docs/',
      '/docs/what-is-drafter/',
      '/docs/why/',
      '/docs/download/',
      '/docs/fountain/',
      '/docs/classic-mode/',
      '/docs/novel/',
      '/docs/threads/',
      '/docs/saving/',
      '/docs/story-atlas/',
      '/docs/drafter-for-claude/',
      '/docs/privacy/',
      '/docs/shortcuts/',
      '/docs/technical/',
      '/docs/whats-new/',
    ]) {
      test(`has no accessibility violations on ${path} (${theme})`, async ({ page }) => {
        await useTheme(page, theme);
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await inTheme(page, theme);
        await clean(page, path);
      });
    }
  });
}

// What a screen reader reads, in the dark theme alone (the tree is the same in both).
test.describe('the accessibility tree', () => {
  test.beforeEach(async ({ page }) => {
    await start(page);
  });

  test('has one banner, one main, and one contentinfo', async ({ page }) => {
    await expect(page.getByRole('banner')).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('contentinfo', { includeHidden: true })).toHaveCount(1);
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();
    // The status bar is the contentinfo; below 640px it is hidden, but for a warning (Task 6).
    if ((page.viewportSize()?.width ?? 0) >= 640) {
      await expect(page.getByRole('contentinfo')).toBeVisible();
    }
  });

  test("gives the Script region its scenes' headings", async ({ page }) => {
    await showTab(page, 'Script');
    await expect(page.getByRole('region', { name: 'Script' })).toMatchAriaSnapshot(`
      - region "Script":
        - heading "INT. KITCHEN - NIGHT" [level=2]
        - heading "EXT. BACK PORCH - LATER" [level=2]
    `);
  });

  test('labels every control', async ({ page }) => {
    const unlabelled: string[] = [];
    const checked: Record<string, number> = {};
    /** Checks every visible control in `scope`, once it shows; each state must have some. */
    const check = async (where: string, scope: Locator) => {
      await expect(scope).toBeVisible();
      checked[where] = 0;
      for (const role of [
        'button',
        'link',
        'textbox',
        'switch',
        'checkbox',
        'combobox',
        'tab',
        'menuitem',
        'menuitemcheckbox',
        'menuitemradio',
        'option',
        'spinbutton',
        'slider',
      ] as const) {
        for (const control of await scope.getByRole(role).all()) {
          if (!(await control.isVisible())) continue;
          checked[where]++;
          const name = await control.evaluate(
            (el) => el.getAttribute('aria-label') ?? el.textContent ?? '',
          );
          try {
            await expect(control).toHaveAccessibleName(/\S/, { timeout: 100 });
          } catch {
            unlabelled.push(`${where}: ${role} ${JSON.stringify(name)}`);
          }
        }
      }
    };
    await showSource(page);
    await check('the page', page.locator('body'));
    await openSettings(page);
    await check('Settings', settingsDialog(page));
    await closeSettings(page);
    await openCountsPanel(page);
    await check('the Counts panel', countsPanel(page));
    await page.keyboard.press('Escape');
    await expect(countsPanel(page)).toBeHidden();
    await mark(page).click();
    await check('the app menu', appMenu(page));
    await page.keyboard.press('Escape');
    await expect(appMenu(page)).toHaveCount(0);
    await openButton(page).click();
    await check('the Scripts menu', scriptsMenu(page));
    await page.keyboard.press('Escape');
    await expect(scriptsMenu(page)).toBeHidden();
    await page.keyboard.press('ControlOrMeta+k');
    await check('the palette', palette(page));
    expect(unlabelled).toEqual([]);
    for (const [where, count] of Object.entries(checked)) {
      expect(count, `controls checked in ${where}`).toBeGreaterThan(0);
    }
    expect(Object.keys(checked)).toHaveLength(6);
  });

  test('names the toolbar’s controls', async ({ page }) => {
    test.skip(!wide(page), 'a phone folds some of these into the app menu');
    await expect(page.getByRole('banner')).toMatchAriaSnapshot(`
      - banner:
        - heading "Drafter" [level=1]
        - button "Drafter menu"
        - text: The Call
        - 'button "Sample: start your own"'
        - button "File"
        - button "Save"
        - button "Save options"
        - button "Export"
        - button /^Go to scene or command/
        - button "Structure" [pressed=false]
        - button "Focus"
        - button "Help"
        - button "Switch to light theme"
    `);
  });

  test('says which element the cursor is in', async ({ page }) => {
    await setText(page, 'INT. HALL - DAY\n\nShe waits.');
    const announcer = page.locator('[aria-live="polite"][aria-atomic="true"]').filter({
      hasText: /\S/,
    });
    await expect(announcer).toHaveText('Action');
    await page.keyboard.press('ControlOrMeta+Home');
    await expect(announcer).toHaveText('Scene heading');
  });

  test('says why an element button did nothing', async ({ page }) => {
    await setText(page, 'MARGARET\n');
    await elementBar(page).getByRole('button', { name: 'Dialogue', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'already dialogue' })).toContainText(
      'type what they say here',
    );
  });

  test('announces a save in the top bar’s save state', async ({ page }) => {
    // With no file picker, a save downloads, so nothing waits on a dialog.
    await removePickers(page);
    await page.reload();
    await expect(editor(page)).toBeAttached();
    await newFromMenu(page, 'New screenplay');
    // The announcement is there for a moment, so what the region says is recorded as it changes.
    await page.evaluate(() => {
      const w = window as unknown as { heard: string[] };
      w.heard = [];
      const region = document.querySelector('[data-save-state] > [role="status"]');
      new MutationObserver(() => {
        if (region?.textContent) w.heard.push(region.textContent);
      }).observe(region as Node, { childList: true, characterData: true, subtree: true });
    });
    await page.keyboard.insertText('ONE');
    await page.keyboard.press('ControlOrMeta+s');
    await takeSaveName(page);
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { heard: string[] }).heard))
      .toContain('Saved');
  });

  test('says what a sprint added when it ends', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-10-26T10:00:00') });
    await page.reload();
    await expect(editor(page)).toBeAttached();
    await openCountsPanel(page);
    await countsPanel(page).getByRole('button', { name: '15 minutes', exact: true }).click();
    await expect(countsPanel(page)).toBeHidden();
    await page.clock.fastForward(15 * 60_000 + 1000);
    await expect(page.locator('[data-sprint-notice]').getByRole('status')).toHaveText(/\S/);
  });
});

test.describe('the tour cards and the help pages', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('gives the card’s primary button a hover whose text keeps 4.5:1', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'a phone has no hover');
    await useTheme(page, 'light');
    await page.goto('/');
    const welcome = page.getByRole('alertdialog', { name: 'Welcome to Drafter' });
    const start = welcome.getByRole('button', { name: 'Take the tour' });
    await expect(start).toBeVisible();
    await start.hover();
    // The primary button's hover, --accent-hover (#d9a33c in the light theme), under --on-accent.
    await expect(start).toHaveCSS('background-color', 'rgb(217, 163, 60)');
    await expect(start).toHaveCSS('color', 'rgb(17, 18, 22)');
  });

  test('scrolls the intro’s text in its own box on a wide screen, and the whole card on a phone', async ({
    page,
  }) => {
    await page.goto('/');
    const welcome = page.getByRole('alertdialog', { name: 'Welcome to Drafter' });
    await welcome.getByRole('button', { name: 'Take the tour' }).focus();
    await page.keyboard.press('Enter');
    const text = page.locator('#intro-description');
    await expect(text).toBeVisible();
    const phone = (page.viewportSize()?.width ?? 0) <= 640;
    await expect(text).toHaveCSS('overflow-y', phone ? 'visible' : 'auto');
    if (phone) await expect(text).toHaveCSS('max-height', 'none');
    else await expect(text).not.toHaveCSS('max-height', 'none');
  });

  test('gives each cheat-sheet example a group with its name', async ({ page }) => {
    await page.goto('/docs/fountain/');
    const examples = page.locator('pre');
    const count = await examples.count();
    expect(count).toBeGreaterThan(0);
    await expect(page.getByRole('group', { name: /example$/ })).toHaveCount(count);
  });
});

// An exported HTML file (HTML export design §9): axe on the file itself, opened as a reader opens
// it, with nothing else answered, in each of its palettes: a screenplay's Pages and Reading views,
// and a Markdown document.
test.describe('an exported HTML file', () => {
  const AT = 'http://exported.drafter.test/file.html';

  /** Exports the open document as HTML from the Export menu, and answers its text. */
  async function exportHtml(page: Page): Promise<string> {
    const download = page.waitForEvent('download');
    await chooseExport(page, 'HTML (.html)');
    const file = await download;
    return await readFile(await file.path(), 'utf8');
  }

  /** Opens `html` in a new page with every other request refused, in `palette`. */
  async function open(browser: Browser, html: string, palette: Theme) {
    const context = await browser.newContext();
    await context.route('**/*', (route) =>
      route.request().url() === AT
        ? route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html })
        : route.abort(),
    );
    const file = await context.newPage();
    await file.goto(AT);
    await file.evaluate(() => document.fonts.ready);
    if (palette === 'light') await file.getByRole('button', { name: 'Light' }).click();
    await expect(file.locator('html')).toHaveAttribute('data-theme', palette);
    return { file, context };
  }

  for (const palette of THEMES) {
    test(`exported HTML has no accessibility violations (${palette} palette)`, async ({
      page,
      browser,
    }) => {
      await removePickers(page);
      await start(page);
      const screenplay = await exportHtml(page);
      await runCommand(page, 'Sample script: Markdown');
      await expect(editor(page)).toContainText('# Sample: Markdown');
      // With a link and a footnote, and its back link, as well as the sample's lists and quote.
      await setText(
        page,
        '# Harbour Notes\n\nSee [the guide](https://fountain.io/syntax).[^1]\n\n## Later\n\n> A quote.\n\n- One\n- Two\n\n`code`\n\n[^1]: A note.\n',
      );
      await expect(editor(page)).toContainText('[^1]: A note.');
      const markdown = await exportHtml(page);

      const script = await open(browser, screenplay, palette);
      try {
        await expect(script.file.locator('main .pages')).toBeVisible();
        expect(await violations(script.file), `a screenplay's Pages (${palette})`).toEqual([]);
        await script.file.getByRole('button', { name: 'Reading' }).click();
        await expect(script.file.locator('main .reading')).toBeVisible();
        expect(await violations(script.file), `a screenplay's Reading (${palette})`).toEqual([]);
      } finally {
        await script.context.close();
      }

      const document = await open(browser, markdown, palette);
      try {
        await expect(document.file.locator('main.document')).toBeVisible();
        expect(await violations(document.file), `a Markdown document (${palette})`).toEqual([]);
      } finally {
        await document.context.close();
      }
    });
  }
});
