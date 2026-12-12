import { parse } from '@drafter/fountain';
import { paginate } from '@drafter/layout';
import { describe, expect, test } from 'vitest';
import { pacingSeries, sceneDialogueShare, sceneIndex, smoothed } from '../src';
import { screenplay } from './helpers';
import { MAX_GROWTH, SCALING_TIMEOUT, scaling } from './scaling';

// Pacing numbers grow with the pages, not faster (color-by-and-pacing plan, budgets).

function make(pages: number) {
  let text = '';
  for (let i = 0; pages > 0; i++) {
    text += `INT. ROOM ${i} - DAY\n\nHe waits by the door for a while.\n\nBOB\n(low)\nNot now.\n\n`;
    if (i % 4 === 3) {
      const doc = parse(text);
      if (paginate(doc, screenplay).pages.filter((p) => p.number > 0).length >= pages) break;
    }
  }
  const doc = parse(text);
  const layout = paginate(doc, screenplay);
  return { layout, index: sceneIndex(doc, screenplay, layout) };
}

describe('pacing of a script', () => {
  test(
    'pacingSeries and sceneDialogueShare grow linearly',
    () => {
      const { growth } = scaling(
        make,
        ({ layout, index }) => {
          smoothed(pacingSeries(layout));
          return sceneDialogueShare(index, layout);
        },
        120,
      );
      expect(growth).toBeLessThan(MAX_GROWTH);
    },
    SCALING_TIMEOUT,
  );
});
