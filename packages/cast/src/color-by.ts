import { normalizeLabel } from '@drafter/notes';
import type { SceneIndex } from '@drafter/outline';
import { dayOrNight, prefixOf } from './place';

/** What the Structure strip colors its scenes by (color-by and pacing design §7.1). */
export type ColorBy = 'scene' | 'inside' | 'time' | 'thread';

/**
 * What each scene shows in a Color by, in scene order: `inside`, `outside`, `both` or `none`;
 * `day`, `night` or `other`; or the scene's thread keys (normalized, in the scene's own order,
 * `[]` for none). One pass over the scenes.
 */
export function colorValues(index: SceneIndex, by: Exclude<ColorBy, 'scene'>): string[][] {
  return index.scenes.map((scene) => {
    if (by === 'inside') return [prefixOf(scene.heading).inside];
    if (by === 'time') {
      const { length } = prefixOf(scene.heading);
      const time = dayOrNight(scene.heading, scene.heading.slice(0, length));
      return [time === 'DAY' ? 'day' : time === 'NIGHT' ? 'night' : 'other'];
    }
    return scene.threads.map(normalizeLabel);
  });
}
