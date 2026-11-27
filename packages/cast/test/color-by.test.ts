import { parse } from '@drafter/fountain';
import { sceneIndex } from '@drafter/outline';
import { expect, test } from 'vitest';
import { colorValues } from '../src';
import { screenplay } from './scripts';

const idx = (...headings: string[]) =>
  sceneIndex(parse(headings.map((h) => `${h}\n\nSomething happens.\n`).join('\n')), screenplay);
const idxWith = (...notes: string[]) =>
  sceneIndex(
    parse(notes.map((n, k) => `INT. PLACE ${k} - DAY\n\nSomething happens. ${n}\n`).join('\n')),
    screenplay,
  );

test('inside or outside from the heading', () => {
  expect(
    colorValues(idx('INT. A - DAY', 'EXT. B - NIGHT', 'INT./EXT. C - DAY', '.A ROOM'), 'inside'),
  ).toEqual([['inside'], ['outside'], ['both'], ['none']]);
});

test('day, night, or other', () => {
  expect(
    colorValues(
      idx('INT. A - DAY', 'EXT. B - NIGHT - CONTINUOUS', 'INT. C - DUSK', 'INT. D'),
      'time',
    ),
  ).toEqual([['day'], ['night'], ['other'], ['other']]);
});

test("a scene's threads, normalized, in its own order", () => {
  expect(colorValues(idxWith('[[Thread: B, a]]', ''), 'thread')).toEqual([['b', 'a'], []]);
});
