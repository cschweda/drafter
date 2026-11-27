import { normalizeLabel } from '@drafter/notes';
import type { SceneIndex } from '@drafter/outline';
import { dayOrNight, insideOf } from './place';

/** What the Structure strip colors its scenes by (color-by and pacing design §7.1). */
export type ColorBy = 'scene' | 'inside' | 'time' | 'thread';

/** The prefix of a heading, as `placeOf` takes it off before it looks for a time. */
const PREFIX = /^\s*(?:INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\/E|E\/I|INT|EXT|EST)\b\.?/i;

/**
 * What each scene shows in a Color by, in scene order: `inside`, `outside`, `both` or `none`;
 * `day`, `night` or `other`; or the scene's thread keys (normalized, in the scene's own order,
 * `[]` for none). One pass over the scenes.
 */
export function colorValues(index: SceneIndex, by: Exclude<ColorBy, 'scene'>): string[][] {
  return index.scenes.map((scene) => {
    if (by === 'inside') return [insideOf(scene.heading)];
    if (by === 'time') {
      const prefix = PREFIX.exec(scene.heading)?.[0] ?? null;
      const time = dayOrNight(scene.heading, prefix);
      return [time === 'DAY' ? 'day' : time === 'NIGHT' ? 'night' : 'other'];
    }
    return scene.threads.map(normalizeLabel);
  });
}
