import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { build } from '../scripts/key-sound.mjs';

// The Electric typewriter sound's recordings are committed twice: the WAV files as they came
// (sounds/selectric/, with their licence and checksums) and the script the app loads
// (app/editor/sounds/selectric.ts), which scripts/key-sound.mjs makes from them.

test('the committed recordings are what the script makes from the WAV files', async () => {
  const committed = await readFile(
    new URL('../app/editor/sounds/selectric.ts', import.meta.url),
    'utf8',
  );
  expect(committed).toBe(await build());
});
