import { parse } from '@drafter/fountain';
import { sceneIndex } from '@drafter/outline';
import { describe, expect, test } from 'vitest';
import { colorValues } from '../src';
import { MAX_GROWTH, SCALING_TIMEOUT, scaling } from './scaling';
import { screenplay } from './scripts';

// The strip's Color by values are read once per scene: time grows with the scenes, not their square.
const make = (n: number) =>
  sceneIndex(
    parse(
      Array.from(
        { length: n },
        (_, k) => `INT. PLACE ${k} - NIGHT\n\nAction. [[Thread: T${k % 9}, U${k % 5}]]\n`,
      ).join('\n'),
    ),
    screenplay,
  );

describe('Color by values', () => {
  test.each(['inside', 'time', 'thread'] as const)(
    '%s grows with the scenes, not with the square of them',
    (by) => {
      const { growth } = scaling(make, (index) => colorValues(index, by), 1000);
      expect(growth).toBeLessThan(MAX_GROWTH);
    },
    SCALING_TIMEOUT,
  );
});
