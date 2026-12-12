import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from './fixtures';
import { longScript } from './long-script';
import { editor, expectScript, runCommand, setText, start, stored, viewTool } from './modules';
import { drafterDatabase, sampleSeenRows } from './seed';

// Pacing in the Stats tab (color-by and pacing design §7.2; plan Task 4): bars for each scene along
// the pages, the dialogue line, the guides, the summary, and the tables a screen reader and the
// keyboard get. It is for scripts and plays alone.

const port = Number(process.env.E2E_PORT ?? 4173);
const withSettings = (rows: { key: string; value: unknown }[] = []) => ({
  storageState: {
    cookies: [],
    origins: [
      {
        origin: `http://localhost:${port}`,
        localStorage: [
          { name: 'drafter-tour-v1', value: 'true' },
          { name: 'drafter-storage-toast-v1', value: 'true' },
        ],
        indexedDB: [drafterDatabase([...sampleSeenRows, ...rows])],
      },
    ],
  },
});

const stats = (page: Page) => page.getByRole('tabpanel', { name: 'Stats', exact: true });
const heading = (page: Page) => stats(page).getByRole('heading', { name: 'Pacing', level: 2 });
const chart = (page: Page) => stats(page).getByTestId('pacing-chart');
const guideLinesOf = (page: Page) => stats(page).getByTestId('pacing-guide-line');
const summary = (page: Page) => stats(page).getByTestId('pacing-summary');

// Two scenes with talk, written for these tests.
const SCRIPT = [
  'Title: The Test',
  '',
  'INT. HALL - DAY',
  '',
  'Ann waits.',
  '',
  'ANN',
  'Is anyone here?',
  '',
  'BOB',
  '(softly)',
  'Only me.',
  '',
  'EXT. YARD - NIGHT',
  '',
  'Rain.',
  '',
].join('\n');

/** A script with its acts marked with # and a scene or two in each. */
const ACTS = [
  '# The Setup',
  '',
  'INT. HALL - DAY',
  '',
  'Ann waits.',
  '',
  '# The Fall',
  '',
  'EXT. YARD - NIGHT',
  '',
  'Rain.',
  '',
].join('\n');

const PLAY = [
  'Title: The Call',
  '',
  '# Act One',
  '',
  '## Scene 1',
  '',
  'A kitchen, late at night.',
  '',
  'ANN',
  'Hello?',
  '',
  '/* drafter',
  '{"v":1,"template":"stage-play-standard"}',
  '*/',
  '',
].join('\n');

/** The script in the editor, then the Stats tab at Pacing. */
async function showPacing(page: Page, text: string) {
  await start(page);
  await setText(page, text);
  await runCommand(page, 'Show stats');
  await (
    await viewTool(
      page,
      page
        .getByRole('navigation', { name: 'Stats sections' })
        .getByRole('link', { name: 'Pacing' }),
    )
  ).click();
  await expect(heading(page)).toBeFocused();
}

const caretLine = (page: Page) =>
  page.evaluate(() => {
    const node = window.getSelection()?.focusNode ?? null;
    const element = node instanceof Element ? node : (node?.parentElement ?? null);
    return element?.closest('.cm-line')?.textContent ?? null;
  });

test.describe('the section', () => {
  test('is in the Stats tab for a screenplay, with its summary and a chart', async ({ page }) => {
    await showPacing(page, SCRIPT);
    await expect(chart(page)).toBeVisible();
    await expect(summary(page)).toHaveText(
      /^Longest scene: INT\. HALL - DAY, \d(\/8)? pp?\. Most dialogue: pages 1 to 1\.$/,
    );
    // The chart fits the width it has, on a phone too.
    const panel = await stats(page).boundingBox();
    const drawn = await chart(page).boundingBox();
    expect(drawn?.width).toBeGreaterThan(100);
    expect((drawn?.x ?? 0) + (drawn?.width ?? 0)).toBeLessThanOrEqual(
      (panel?.x ?? 0) + (panel?.width ?? 0) + 1,
    );
    // The line's equivalent, and the tables.
    const byScene = stats(page).getByRole('table', { name: 'Pacing' });
    await expect(byScene.getByRole('columnheader')).toHaveText([
      'Scene',
      'Page',
      'Length',
      'Time',
      'Dialogue share',
    ]);
    await expect(byScene.getByRole('row')).toHaveCount(3);
    await expect(byScene.getByRole('row').nth(1).getByRole('cell').last()).toHaveText(/^\d+%$/);
    await expect(byScene.getByRole('row').nth(2).getByRole('cell').last()).toHaveText('0%');
  });

  test('is there for a stage play', async ({ page }) => {
    await showPacing(page, PLAY);
    await expect(chart(page)).toBeVisible();
    await expect(summary(page)).toContainText('Longest scene:');
  });

  test('is not there for a novel or Markdown', async ({ page }) => {
    await start(page);
    for (const name of ['New novel', 'Document: Markdown (plain text)']) {
      await runCommand(page, name);
      await runCommand(page, 'Show stats');
      await expect(stats(page).getByRole('heading', { name: 'Overview', level: 2 })).toBeVisible();
      await expect(heading(page)).toHaveCount(0);
      await expect(page.getByRole('navigation', { name: 'Stats sections' })).toHaveCount(0);
    }
  });

  test('a script with no dialogue says so, and one with no scenes is empty', async ({ page }) => {
    await showPacing(page, 'INT. HALL - DAY\n\nAnn waits.\n');
    await expect(summary(page)).toContainText('No dialogue yet.');
    await setText(page, 'Title: Nothing yet\n');
    await runCommand(page, 'Show stats');
    await expect(
      stats(page).getByText('No scenes yet. Each scene heading you write shows here.').last(),
    ).toBeVisible();
    await expect(chart(page)).toHaveCount(0);
  });

  test('a scene’s button puts the cursor in that scene, and Dialogue by page opens a table', async ({
    page,
  }) => {
    await showPacing(page, SCRIPT);
    const byScene = stats(page).getByRole('table', { name: 'Pacing' });
    await byScene.getByRole('button', { name: 'EXT. YARD - NIGHT' }).click();
    await expect(editor(page)).toBeFocused();
    expect(await caretLine(page)).toBe('EXT. YARD - NIGHT');
    // On a phone the editor took the pane: back to the Stats tab.
    await runCommand(page, 'Show stats');
    const byPage = stats(page).getByRole('table', { name: 'Dialogue by page' });
    await expect(byPage).toBeHidden();
    await stats(page).getByText('Dialogue by page', { exact: true }).click();
    await expect(byPage.getByRole('columnheader')).toHaveText(['Page', 'Dialogue share']);
    await expect(byPage.getByRole('row')).toHaveCount(2);
  });
});

test.describe('the guides', () => {
  test('a choice draws its labeled lines, and is kept on reload', async ({ page }) => {
    await showPacing(page, SCRIPT);
    await expect(guideLinesOf(page)).toHaveCount(0);
    await expect(stats(page).getByRole('radio', { name: 'None' })).toBeChecked();
    await stats(page).getByRole('radio', { name: 'Three acts' }).check();
    await expect(guideLinesOf(page)).toHaveCount(3);
    await expect(
      stats(page)
        .getByRole('listitem')
        .filter({ hasText: /^Act (I|II|III), page/ }),
    ).toHaveText(['Act I, page 1', /^Act II, page \d+$/, /^Act III, page \d+$/]);
    // The chart's own labels (drawn, so read from the picture): the act's name, not a flag.
    const drawn = chart(page).locator('.guide text');
    await expect(drawn.first()).toHaveText('Act I, p. 1');
    for (const text of await drawn.allTextContents())
      expect(text).toMatch(/^Act (I|II|III), p\. \d+$/);
    await stats(page).getByRole('radio', { name: 'Five acts' }).check();
    await expect(guideLinesOf(page)).toHaveCount(5);
    expect((await stored(page)).pacingGuide).toBe('five');
    await page.reload();
    await expectScript(page, 'The Test');
    await runCommand(page, 'Show stats');
    await expect(stats(page).getByRole('radio', { name: 'Five acts' })).toBeChecked();
    await expect(guideLinesOf(page)).toHaveCount(5);
    await expect(stats(page).getByText('A guide, not a rule.')).toBeVisible();
  });

  test('Your acts are labeled by their titles', async ({ page }) => {
    await showPacing(page, ACTS);
    const yours = stats(page).getByRole('radio', { name: 'Your acts' });
    await expect(yours).toBeEnabled();
    await expect(stats(page).getByText('Mark acts with # to see them here.')).toHaveCount(0);
    await yours.check();
    await expect(guideLinesOf(page)).toHaveCount(2);
    await expect(
      stats(page)
        .getByRole('listitem')
        .filter({ hasText: /^(The Setup|The Fall), page/ }),
    ).toHaveText(['The Setup, page 1', /^The Fall, page \d+$/]);
    const drawn = chart(page).locator('.guide text');
    await expect(drawn.first()).toHaveText('The Setup, p. 1');
    for (const text of await drawn.allTextContents()) {
      expect(text).toMatch(/^(The Setup|The Fall), p\. \d+$/);
    }
  });

  test.describe('a stored Your acts on a script that marks none', () => {
    test.use(withSettings([{ key: 'pacingGuide', value: 'yours' }]));

    test('is disabled with its hint and draws no lines, and the choice is kept', async ({
      page,
    }) => {
      await showPacing(page, SCRIPT);
      const yours = stats(page).getByRole('radio', { name: 'Your acts' });
      await expect(yours).toBeDisabled();
      await expect(yours).toHaveAccessibleDescription('Mark acts with # to see them here.');
      await expect(chart(page)).toBeVisible();
      await expect(guideLinesOf(page)).toHaveCount(0);
      expect((await stored(page)).pacingGuide).toBe('yours');
      // Marking acts brings the lines back without a new choice.
      await setText(page, ACTS);
      await runCommand(page, 'Show stats');
      await expect(guideLinesOf(page)).toHaveCount(2);
    });
  });
});

test.describe('pages that are not laid out yet', () => {
  test.use(
    withSettings([
      { key: 'structureStrip', value: true },
      { key: 'stripColorBy', value: 'time' },
    ]),
  );

  test('Pacing waits and draws nothing, while Color by still reads the headings', async ({
    page,
    isMobile,
  }) => {
    // The layout's worker never starts, so no page is ever drawn.
    await page.addInitScript(() => {
      const Real = window.Worker;
      window.Worker = class extends Real {
        constructor(url: string | URL, options?: WorkerOptions) {
          if (String(url).includes('layout')) throw new Error('no layout worker');
          super(url, options);
        }
      } as typeof Worker;
    });
    await showPacing(page, SCRIPT);
    await expect(stats(page).getByText('Pacing waits for the pages.').last()).toBeVisible();
    await expect(chart(page)).toHaveCount(0);
    await expect(stats(page).getByRole('table', { name: 'Pacing' })).toHaveCount(0);
    if (!isMobile) {
      const legend = page.getByRole('group', { name: 'Structure strip' }).getByRole('button', {
        name: 'Color by: Day or night',
      });
      await expect(legend).toBeVisible();
    }
  });
});

test.describe('typing and loading with Pacing shown', () => {
  test.skip(({ isMobile }) => !!isMobile, 'typing needs the editor beside the Stats tab');

  /** Counts the frames in which the chart, the scene table or an opened disclosure was missing. */
  const watchFrames = (page: Page) =>
    page.evaluate(() => {
      const w = window as unknown as { gone: string[]; stop: boolean };
      w.gone = [];
      w.stop = false;
      const tick = () => {
        const by = document.querySelector('details.by-page') as HTMLDetailsElement | null;
        if (!document.querySelector('[data-testid=pacing-chart]')) w.gone.push('chart');
        else if (!by) w.gone.push('disclosure');
        else if (!by.open) w.gone.push('closed');
        if (!w.stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

  test('a new paragraph keeps the chart and an opened Dialogue by page, and then shows it', async ({
    page,
  }) => {
    await showPacing(page, SCRIPT);
    await stats(page).getByText('Dialogue by page', { exact: true }).click();
    const byPage = stats(page).getByRole('table', { name: 'Dialogue by page' });
    await expect(byPage).toBeVisible();
    const byScene = stats(page).getByRole('table', { name: 'Pacing' });
    await expect(byScene.getByRole('row')).toHaveCount(3);
    await watchFrames(page);
    await editor(page).click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('INT. LATER - NIGHT', { delay: 80 });
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Ann sits.', { delay: 80 });
    // The new scene arrives with the new layout, and the chart was never taken down for it.
    await expect(byScene.getByRole('row')).toHaveCount(4);
    await page.waitForTimeout(300);
    const gone = await page.evaluate(() => {
      (window as unknown as { stop: boolean }).stop = true;
      return (window as unknown as { gone: string[] }).gone;
    });
    expect(gone).toEqual([]);
    await expect(chart(page)).toBeVisible();
    await expect(byPage).toBeVisible();
  });

  test('loading another script never shows the first script’s numbers', async ({ page }) => {
    await showPacing(page, SCRIPT);
    await expect(summary(page)).toContainText('INT. HALL - DAY');
    await runCommand(page, 'New guided screenplay');
    await expect(editor(page)).not.toContainText('INT. HALL - DAY');
    await page.evaluate(() => {
      const w = window as unknown as { stale: number; stop: boolean };
      w.stale = 0;
      w.stop = false;
      const tick = () => {
        const text = document.querySelector('[data-testid=pacing-summary]')?.textContent ?? '';
        if (text.includes('INT. HALL - DAY')) w.stale++;
        if (!w.stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await expect(summary(page)).toContainText('Longest scene:');
    await expect(summary(page)).not.toContainText('INT. HALL - DAY');
    const stale = await page.evaluate(() => {
      (window as unknown as { stop: boolean }).stop = true;
      return (window as unknown as { stale: number }).stale;
    });
    expect(stale).toBe(0);
  });
});

// axe on the section, in both themes, at both widths.
for (const theme of ['dark', 'light'] as const) {
  for (const width of [390, 1440]) {
    test.describe(`axe, ${theme} theme at ${width} px`, () => {
      test('Pacing, with its guides, has no violations', async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem('nuxt-color-mode', t), theme);
        await page.setViewportSize({ width, height: 900 });
        await showPacing(page, ACTS);
        await stats(page).getByRole('radio', { name: 'Your acts' }).check();
        await stats(page).getByText('Dialogue by page', { exact: true }).click();
        await expect(chart(page)).toBeVisible();
        const { violations } = await new AxeBuilder({ page })
          .include('#stats-pacing')
          .include('#panel-stats')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(
          violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target).join(', ')}`),
        ).toEqual([]);
      });
    });
  }
}

test('keyboard: the radios and the scene buttons are reached with Tab and the arrow keys', async ({
  page,
}) => {
  await showPacing(page, ACTS);
  await stats(page).getByRole('radio', { name: 'None' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(stats(page).getByRole('radio', { name: 'Three acts' })).toBeChecked();
  await expect(guideLinesOf(page)).toHaveCount(3);
  const button = stats(page).getByRole('table', { name: 'Pacing' }).getByRole('button').first();
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(editor(page)).toBeFocused();
});

// The long-task budget: a Chromium API, run on its own (see novel-counts.spec.ts), and skipped by
// name in CI ("long task").
test.describe('Typing with Pacing shown', () => {
  test.skip(
    ({ browserName, isMobile }) => browserName !== 'chromium' || !!isMobile,
    'long tasks are a Chromium API; two panes need a wide screen',
  );
  test.skip(
    () => !process.env.DRAFTER_LONG_TASK,
    'a release gate step of its own: DRAFTER_LONG_TASK=1, alone, one worker',
  );

  test('typing for 5 s with Pacing shown makes no long task', async ({ page }) => {
    test.setTimeout(180_000);
    await start(page);
    await setText(page, longScript());
    await runCommand(page, 'Show stats');
    await expect(heading(page)).toBeVisible({ timeout: 60_000 });
    await expect(chart(page)).toBeVisible({ timeout: 60_000 });
    await page.evaluate(() => {
      const long: number[] = [];
      (window as unknown as { longTasks: number[] }).longTasks = long;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) long.push(entry.duration);
      }).observe({ type: 'longtask', buffered: false });
    });
    await editor(page).click();
    await page.keyboard.press('ControlOrMeta+Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.type('Typing into a long script, one letter at a time. ', { delay: 60 });
    await page.keyboard.type('And a little more, to fill five seconds of it. ', { delay: 60 });
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('A new paragraph, which changes the number of blocks. ', {
      delay: 60,
    });
    await page.waitForTimeout(500);
    const long = await page.evaluate(
      () => (window as unknown as { longTasks: number[] }).longTasks,
    );
    expect(long.filter((ms) => ms > 50)).toEqual([]);
  });
});
