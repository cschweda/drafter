import { expect, type Page, test } from './fixtures';
import { editor, openSettings, settingsDialog, showSource, start } from './modules';

// Typewriter sounds: off until turned on, by the speaker button in the status bar, the same button
// among the Source's header icons, or Settings,
// and in the sound Settings → Typewriter sound names. What a sound sounds like is no browser
// test's to say; these check the switches, and that the Electric sound's recordings load and play
// under the page's Content-Security-Policy with nothing fetched from anywhere else.

/** The status bar's speaker (the Source's header has the same switch; headerButton). */
const barButton = (page: Page) => page.locator('button[data-item="sounds"]');
const headerButton = (page: Page) =>
  page
    .getByRole('group', { name: 'Source view' })
    .getByRole('button', { name: 'Typewriter sounds', exact: true });
const switchOf = (page: Page) =>
  settingsDialog(page).getByRole('switch', { name: 'Typewriter sounds' });
const soundOf = (page: Page) =>
  settingsDialog(page).getByRole('combobox', { name: 'Typewriter sound', exact: true });

/** Counts the sounds the page starts, from before any of its scripts run. */
async function countSounds(page: Page) {
  await page.addInitScript(() => {
    const counts = { started: 0 };
    (window as unknown as { __sounds: typeof counts }).__sounds = counts;
    const proto = AudioBufferSourceNode.prototype;
    const start = proto.start;
    proto.start = function (...args: Parameters<typeof start>) {
      counts.started++;
      return start.apply(this, args);
    };
  });
}
const started = (page: Page) =>
  page.evaluate(() => (window as unknown as { __sounds: { started: number } }).__sounds.started);

test.describe('typewriter sounds', () => {
  test('are off until the speaker button turns them on, and Settings says the same', async ({
    page,
  }) => {
    await countSounds(page);
    await start(page);
    await showSource(page);
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'false');
    await editor(page).click();
    await page.keyboard.type('quiet');
    expect(await started(page)).toBe(0);

    await barButton(page).click();
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'true');
    await openSettings(page);
    await expect(switchOf(page)).toBeChecked();
    // Electric until the writer chooses.
    await expect(soundOf(page)).toHaveValue('electric');
    await switchOf(page).uncheck();
    await page.keyboard.press('Escape');
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'false');
  });

  test('the Source header’s speaker is the same switch as the status bar’s', async ({ page }) => {
    await start(page);
    await showSource(page);
    await expect(headerButton(page)).toHaveAttribute('aria-pressed', 'false');
    await headerButton(page).click();
    await expect(headerButton(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(barButton(page)).toHaveAttribute('aria-pressed', 'true');
    await barButton(page).click();
    await expect(headerButton(page)).toHaveAttribute('aria-pressed', 'false');
  });

  test('Electric loads its recordings from the app alone and plays a strike for each key', async ({
    page,
  }) => {
    const asked: string[] = [];
    const refused: string[] = [];
    page.on('request', (request) => {
      if (request.url().startsWith('http')) asked.push(request.url());
    });
    page.on('console', (message) => {
      if (/Content Security Policy|Content-Security-Policy/i.test(message.text()))
        refused.push(message.text());
    });
    await countSounds(page);
    await start(page);
    await showSource(page);
    await barButton(page).click();
    await editor(page).click();
    // The first key asks for the recordings; the keys after it sound.
    await page.keyboard.type('a');
    await expect
      .poll(async () => {
        await page.keyboard.type('b');
        return started(page);
      })
      .toBeGreaterThanOrEqual(2);
    const here = new URL(page.url()).origin;
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.filter((url) => new URL(url).origin !== here)).toEqual([]);
    expect(refused).toEqual([]);
  });

  test('Manual, chosen in Settings, is kept and plays its clack', async ({ page }) => {
    await countSounds(page);
    await start(page);
    await showSource(page);
    await openSettings(page);
    await switchOf(page).check();
    await soundOf(page).selectOption('manual');
    await page.keyboard.press('Escape');
    await editor(page).click();
    await page.keyboard.type('abc');
    // A clack is one source a key, and Manual has no release.
    expect(await started(page)).toBe(3);

    await page.reload();
    await showSource(page);
    await openSettings(page);
    await expect(switchOf(page)).toBeChecked();
    await expect(soundOf(page)).toHaveValue('manual');
  });
});
