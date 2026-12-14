import { expect, type Page, test } from './fixtures';
import { expectScript, showView } from './modules';
import { stateWithSettings } from './seed';

// Page colour's three more whites, and Preview paper (2026-12-14): a Markdown document's preview
// on a sheet in one of them, or on none, the default. On screen only.

const WHITES = {
  bright: 'rgb(255, 255, 255)',
  soft: 'rgb(247, 245, 239)',
  cream: 'rgb(243, 236, 217)',
} as const;

const settingsDialog = (page: Page) => page.getByRole('dialog', { name: 'Settings' });
const preview = (page: Page) => page.getByRole('article', { name: 'Preview' });
const sheet = (page: Page) => preview(page).locator('.sheet');
const colorsOf = (page: Page) =>
  sheet(page).evaluate((el) => ({
    paper: getComputedStyle(el).backgroundColor,
    ink: getComputedStyle(el).color,
  }));

async function choose(page: Page, label: 'Page colour' | 'Preview paper', value: string) {
  await page.keyboard.press('ControlOrMeta+,');
  await expect(settingsDialog(page)).toBeVisible();
  await settingsDialog(page).getByLabel(label).selectOption(value);
  await settingsDialog(page).getByRole('button', { name: 'Done' }).click();
  await expect(settingsDialog(page)).toBeHidden();
}

async function newMarkdown(page: Page) {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page
    .getByRole('group', { name: 'Scripts', exact: true })
    .getByRole('button', { name: 'New Markdown document' })
    .click();
  await expect(page.locator('.cm-content')).toContainText('# Untitled');
  await showView(page, 'Preview');
}

test('each white is the script page’s colour, the same in both themes', async ({ page }) => {
  await page.goto('/');
  await expectScript(page, 'The Call');
  await showView(page, 'Script');
  const paper = () =>
    page
      .locator('.on-sheet .drafter-page')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  for (const [color, shade] of Object.entries(WHITES)) {
    await choose(page, 'Page colour', color);
    await expect(page.locator('html')).toHaveAttribute('data-page-color', color);
    await showView(page, 'Script');
    await expect.poll(paper, color).toBe(shade);
  }
});

test('a Markdown preview has no paper until asked, then a sheet with dark type in the dark theme', async ({
  page,
}) => {
  await page.goto('/');
  await expectScript(page, 'The Call');
  await newMarkdown(page);
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(preview(page)).toHaveAttribute('data-paper', 'none');
  // The dark theme's own page, with light type.
  expect(await colorsOf(page)).toEqual({ paper: 'rgb(27, 30, 37)', ink: 'rgb(232, 234, 238)' });

  for (const [paper, shade] of Object.entries(WHITES)) {
    await choose(page, 'Preview paper', paper);
    await showView(page, 'Preview');
    await expect
      .poll(() => colorsOf(page), paper)
      .toEqual({ paper: shade, ink: 'rgb(28, 28, 28)' });
  }
  // Paper is the page's own paper: warm in the dark theme.
  await choose(page, 'Preview paper', 'paper');
  await showView(page, 'Preview');
  await expect
    .poll(() => colorsOf(page))
    .toEqual({ paper: 'rgb(232, 228, 218)', ink: 'rgb(28, 28, 28)' });

  await choose(page, 'Preview paper', 'none');
  await showView(page, 'Preview');
  await expect.poll(async () => (await colorsOf(page)).paper).toBe('rgb(27, 30, 37)');
});

test.describe('with Preview paper Cream stored', () => {
  test.use({ storageState: stateWithSettings([{ key: 'previewPaper', value: 'cream' }]) });

  test('a new visit draws the preview on cream, and the question shows the choice', async ({
    page,
  }) => {
    await page.goto('/');
    await expectScript(page, 'The Call');
    // Making a script of the writer's own a Markdown document asks first, and shows Preview paper.
    await page.getByRole('button', { name: 'File', exact: true }).click();
    await page
      .getByRole('group', { name: 'Scripts', exact: true })
      .getByRole('button', { name: 'New screenplay' })
      .click();
    await expect(page.locator('.cm-content')).toContainText('Untitled Screenplay');
    await page.keyboard.press('ControlOrMeta+k');
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await palette.locator('input').fill('Document: Markdown (plain text)');
    await palette.getByRole('option', { name: 'Document: Markdown (plain text)' }).click();
    const question = page.getByRole('dialog', { name: 'Make this a Markdown document?' });
    await expect(question).toBeVisible();
    const paper = question.getByLabel('Preview paper');
    await expect(paper).toHaveValue('cream');
    await paper.selectOption('soft');
    await question.getByRole('button', { name: 'Make it Markdown' }).click();
    await expect(question).toBeHidden();
    await showView(page, 'Preview');
    await expect.poll(async () => (await colorsOf(page)).paper).toBe(WHITES.soft);
  });
});
