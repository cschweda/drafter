import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from './fixtures';
import { editor, palette, runCommand, setText, start, stored } from './modules';
import { drafterDatabase, sampleSeenRows } from './seed';

// Color by on the Structure strip (color-by and pacing design §7.1; plan Task 2): the block menu's
// Color by, the palette's Color the strip by…, the legend and its button, the words each block's
// name gains, bands for a scene in several threads, a stage play's two choices, and axe in both
// themes at both widths. The strip is off by default and never on a phone, so these start with it
// stored on and skip the phone projects (strip.spec.ts checks that a phone shows none).

const port = Number(process.env.E2E_PORT ?? 4173);
const withStrip = (more: { key: string; value: unknown }[] = []) => ({
  storageState: {
    cookies: [],
    origins: [
      {
        origin: `http://localhost:${port}`,
        localStorage: [
          { name: 'drafter-tour-v1', value: 'true' },
          { name: 'drafter-storage-toast-v1', value: 'true' },
        ],
        indexedDB: [
          drafterDatabase([...sampleSeenRows, { key: 'structureStrip', value: true }, ...more]),
        ],
      },
    ],
  },
});

const SCRIPT = [
  'Title: The Test',
  '',
  'INT. HALL - DAY',
  '',
  'Ann waits.',
  '',
  'EXT. YARD - NIGHT',
  '',
  'Bob runs.',
  '',
  'INT./EXT. CAR - DUSK',
  '',
  '[[Thread: A, B, C, D, E]]',
  '',
  'Rain.',
  '',
  '.A ROOM',
  '',
  'Quiet.',
  '',
].join('\n');

const strip = (page: Page) => page.getByRole('group', { name: 'Structure strip' });
const scenes = (page: Page) => strip(page).getByRole('group', { name: 'Scenes', exact: true });
const sceneBlock = (page: Page, name: RegExp) => scenes(page).getByRole('button', { name });
const legendButton = (page: Page) => strip(page).getByRole('button', { name: /^Color by: / });
const menu = (page: Page) =>
  page.getByRole('menu', { name: /^Actions for / }).and(page.locator('[data-state="open"]'));
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Color the strip by…' });

test.beforeEach(() => {
  test.skip(test.info().project.name.startsWith('phone'), 'a phone shows no strip');
});

async function open(page: Page, text = SCRIPT) {
  await start(page);
  await setText(page, text);
  await expect(scenes(page).getByRole('button')).toHaveCount(text === SCRIPT ? 4 : 1);
}

/** The block's menu, from a right-click, and its Color by submenu opened. */
async function colorByMenu(page: Page, block: RegExp) {
  await sceneBlock(page, block).click({ button: 'right' });
  await expect(menu(page)).toBeVisible();
  await page.getByRole('menuitem', { name: 'Color by' }).click();
}

test.describe('Color by', () => {
  test.use(withStrip());

  test('Day or night from a block’s menu: a legend, names that end in the value, kept on reload', async ({
    page,
  }) => {
    await open(page);
    await expect(legendButton(page)).toHaveCount(0);
    await colorByMenu(page, /^Scene \d+, INT\. HALL/);
    await expect(page.getByRole('menuitemcheckbox')).toHaveText([
      'Scene color',
      'Inside or outside',
      'Day or night',
      'Thread',
    ]);
    await page.getByRole('menuitemcheckbox', { name: 'Day or night' }).click();
    await expect(legendButton(page)).toHaveText('Color by: Day or night');
    const legend = strip(page).getByRole('list');
    await expect(legend.getByRole('listitem')).toHaveText(['Day', 'Night', 'Other']);
    await expect(sceneBlock(page, /EXT\. YARD - NIGHT/)).toHaveAccessibleName(/, night$/);
    await expect(sceneBlock(page, /INT\. HALL - DAY/)).toHaveAccessibleName(/, day$/);
    expect((await stored(page)).stripColorBy).toBe('time');
    await page.reload();
    await expect(legendButton(page)).toHaveText('Color by: Day or night');
    await expect(sceneBlock(page, /EXT\. YARD - NIGHT/)).toHaveAccessibleName(/, night$/);
  });

  test('the palette command and the legend’s button open the same radio choice', async ({
    page,
  }) => {
    await open(page);
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.insertText('script map');
    await expect(palette(page).getByRole('option', { name: 'Color the strip by…' })).toBeVisible();
    await page.keyboard.press('Escape');
    await runCommand(page, 'Color the strip by…');
    await expect(dialog(page)).toBeVisible();
    await expect(dialog(page).getByRole('radio')).toHaveCount(4);
    await expect(dialog(page).getByRole('radio', { name: 'Scene color' })).toBeChecked();
    await dialog(page).getByRole('radio', { name: 'Inside or outside' }).check();
    await dialog(page).getByRole('button', { name: 'Close' }).click();
    await expect(dialog(page)).toBeHidden();
    // Opened from the palette, which is gone by now: focus goes to the editor.
    await expect(editor(page)).toBeFocused();
    await expect(strip(page).getByRole('list').getByRole('listitem')).toHaveText([
      'Inside',
      'Outside',
      'Both',
      'None',
    ]);
    await expect(sceneBlock(page, /INT\. HALL/)).toHaveAccessibleName(/, inside$/);
    await expect(sceneBlock(page, /A ROOM/)).toHaveAccessibleName(/, no inside or outside$/);
    // The legend's button reopens the choice, with the current one chosen.
    // Opened with the keyboard: Safari doesn't focus a button on a click, so a click has none to return to.
    await legendButton(page).focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page).getByRole('radio', { name: 'Inside or outside' })).toBeChecked();
    // Closed without a change, it gives focus back to the button that opened it.
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await expect(legendButton(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await dialog(page).getByRole('radio', { name: 'Scene color' }).check();
    await page.keyboard.press('Escape');
    await expect(legendButton(page)).toHaveCount(0);
  });

  test('keyboard: the context-menu key opens the block menu, and the choice is made with Enter', async ({
    page,
  }) => {
    await open(page);
    await sceneBlock(page, /INT\. HALL/).focus();
    await page.keyboard.press('Shift+F10');
    await expect(menu(page)).toBeVisible();
    await page.getByRole('menuitem', { name: 'Color by' }).focus();
    await page.keyboard.press('ArrowRight');
    await page.getByRole('menuitemcheckbox', { name: 'Day or night' }).focus();
    await page.keyboard.press('Enter');
    await expect(legendButton(page)).toBeVisible();
    // Focus is back on the block it was for.
    await expect(sceneBlock(page, /INT\. HALL/)).toBeFocused();
  });

  test('Thread: a scene in five threads draws five bands of at least 1 px and names all five', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await open(page);
    await colorByMenu(page, /^Scene \d+, INT\. HALL/);
    await page.getByRole('menuitemcheckbox', { name: 'Thread' }).click();
    const car = sceneBlock(page, /CAR - DUSK/);
    await expect(car).toHaveAccessibleName(/, threads A, B, C, D and E$/);
    await expect(sceneBlock(page, /INT\. HALL/)).toHaveAccessibleName(/, no thread$/);
    const bands = await car
      .locator('.band')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    expect(bands).toHaveLength(5);
    expect(Math.min(...bands)).toBeGreaterThanOrEqual(1);
    expect((await car.boundingBox())?.width).toBeGreaterThan(0);
    const legend = strip(page).getByRole('list').getByRole('listitem');
    await expect(legend).toHaveText(['A', 'B', 'C', 'D', 'E', 'No thread']);
    // The threads session is held only while Color by is Thread: Scene color lets go.
    await colorByMenu(page, /CAR - DUSK/);
    await page.getByRole('menuitemcheckbox', { name: 'Scene color' }).click();
    await expect(car.locator('.band')).toHaveCount(0);
    await expect(car).not.toHaveAccessibleName(/thread/);
  });
});

test.describe('a stage play whose device setting is Day or night', () => {
  test.use(withStrip([{ key: 'stripColorBy', value: 'time' }]));

  test('shows Scene color with no legend, and offers only Scene color and Thread', async ({
    page,
  }) => {
    const play = [
      'Title: The Call',
      '',
      '# Act One',
      '',
      '## Scene 1',
      '',
      'A kitchen, late at night.',
      '',
      '/* drafter',
      '{"v":1,"template":"stage-play-standard"}',
      '*/',
      '',
    ].join('\n');
    await start(page);
    await setText(page, play);
    await expect(scenes(page).getByRole('button')).toHaveCount(1);
    await expect(legendButton(page)).toHaveCount(0);
    await expect(scenes(page).getByRole('button').first()).not.toHaveAccessibleName(
      /, (day|night|other)/,
    );
    await scenes(page).getByRole('button').first().click({ button: 'right' });
    await expect(menu(page)).toBeVisible();
    await page.getByRole('menuitem', { name: 'Color by' }).click();
    await expect(page.getByRole('menuitemcheckbox')).toHaveText(['Scene color', 'Thread']);
    await expect(page.getByRole('menuitemcheckbox', { name: 'Scene color' })).toBeChecked();
    await page.keyboard.press('Escape');
    // The stored choice is untouched: a screenplay still reads it.
    expect((await stored(page)).stripColorBy).toBe('time');
  });
});

// axe on the strip with the legend, in both themes, at both widths.
for (const theme of ['dark', 'light'] as const) {
  for (const width of [1024, 1440]) {
    test.describe(`axe, ${theme} theme at ${width} px`, () => {
      test.use(withStrip([{ key: 'stripColorBy', value: 'thread' }]));

      test('the strip and its legend have no violations', async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem('nuxt-color-mode', t), theme);
        await page.setViewportSize({ width, height: 768 });
        await open(page);
        await expect(legendButton(page)).toBeVisible();
        for (const by of ['thread', 'inside', 'time'] as const) {
          if (by !== 'thread') {
            await legendButton(page).click();
            await dialog(page)
              .getByRole('radio', { name: by === 'inside' ? 'Inside or outside' : 'Day or night' })
              .check();
            await page.keyboard.press('Escape');
            await expect(dialog(page)).toBeHidden();
          }
          await page.evaluate(() =>
            Promise.all(
              document
                .getAnimations()
                .filter(
                  (a) => a.effect?.getComputedTiming().iterations !== Number.POSITIVE_INFINITY,
                )
                .filter(
                  (a) => !(a instanceof CSSAnimation && a.animationName.startsWith('cm-blink')),
                )
                .map((a) => a.finished.catch(() => {})),
            ),
          );
          const { violations } = await new AxeBuilder({ page })
            .include('[aria-label="Structure strip"]')
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze();
          expect(
            violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(', ')}`),
            `${by} in the ${theme} theme at ${width}`,
          ).toEqual([]);
        }
      });
    });
  }
}
