import { parse } from '@drafter/fountain';
import { paginate } from '@drafter/layout';
import { pacingSeries, sceneDialogueShare, sceneIndex } from '@drafter/outline';
import { builtins, type Template } from '@drafter/templates';
import { describe, expect, test } from 'vitest';
import {
  actStarts,
  guideLines,
  pageRows,
  sceneRows,
  sharePercent,
  summaryLine,
} from '../app/stats/pacing-labels';
import { DEFAULT_RATES } from '../app/stats/time-format';

const template = builtins['us-screenplay'] as Template;
const make = (text: string) => {
  const doc = parse(text);
  const layout = paginate(doc, template);
  const index = sceneIndex(doc, template, layout);
  return { layout, index, series: pacingSeries(layout) };
};

const TALKY = `INT. HALL - DAY\n\nThe hall.\n\nBOB\nHello there.\n\nAMY\nHi.\n\nEXT. YARD - NIGHT\n\nRain.\n`;

describe('the summary', () => {
  test('names the longest scene and the page window with the most dialogue', () => {
    const { index, series } = make(TALKY);
    expect(summaryLine(index.scenes, series)).toBe(
      'Longest scene: INT. HALL - DAY, 2/8 p. Most dialogue: pages 1 to 1.',
    );
  });

  test('a script with no dialogue says so', () => {
    const { index, series } = make(`INT. HALL - DAY\n\nThe hall.\n`);
    expect(summaryLine(index.scenes, series)).toBe(
      'Longest scene: INT. HALL - DAY, 1/8 p. No dialogue yet.',
    );
  });

  test('ties go to the first scene, and a long scene is spelled in pages', () => {
    const body = Array.from({ length: 40 }, (_, i) => `Line ${i}.`).join('\n\n');
    const { index, series } = make(`INT. A - DAY\n\n${body}\n\nINT. B - DAY\n\nx\n`);
    expect(summaryLine(index.scenes, series)).toMatch(
      /^Longest scene: INT\. A - DAY, \d+( \d\/8)? pp\. /,
    );
  });
});

describe('the By scene rows', () => {
  test('carry heading, page, length, time and a whole-percent dialogue share', () => {
    const { index, layout } = make(TALKY);
    const rows = sceneRows(index.scenes, sceneDialogueShare(index, layout), DEFAULT_RATES);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ heading: 'INT. HALL - DAY', page: '1', length: '2/8 p' });
    expect(rows[0]?.share).toMatch(/^\d+%$/);
    expect(rows[1]?.share).toBe('0%');
    expect(rows[0]?.time).toMatch(/s$/);
  });

  test('a scene with no printed lines shows a dash', () => {
    expect(sharePercent(null)).toBe('—');
    expect(sharePercent(0.456)).toBe('46%');
    expect(sharePercent(1)).toBe('100%');
  });
});

describe('the Dialogue by page rows', () => {
  test('one per page, raw share as a whole percent, a dash for an empty page', () => {
    expect(
      pageRows([
        { page: 1, share: 0.5 },
        { page: 2, share: null },
      ]),
    ).toEqual([
      { page: '1', share: '50%' },
      { page: '2', share: '—' },
    ]);
  });
});

describe('the guides', () => {
  test('none draws nothing', () => {
    expect(guideLines('none', 100, [])).toEqual([]);
  });
  test('three and five acts start with Act I at the left edge', () => {
    expect(guideLines('three', 120, [])).toEqual([
      { label: 'Act I', page: 1 },
      { label: 'Act II', page: 30 },
      { label: 'Act III', page: 90 },
    ]);
    expect(guideLines('five', 120, []).map((g) => g.label)).toEqual([
      'Act I',
      'Act II',
      'Act III',
      'Act IV',
      'Act V',
    ]);
  });
  test('your acts are labeled by their titles, and none marked draws nothing', () => {
    const acts = [
      { title: 'The setup', page: 1 },
      { title: 'The fall', page: 40 },
    ];
    expect(guideLines('yours', 100, acts)).toEqual([
      { label: 'The setup', page: 1 },
      { label: 'The fall', page: 40 },
    ]);
    expect(guideLines('yours', 100, [])).toEqual([]);
  });
});

describe('the marked acts', () => {
  test('start where their heading prints', () => {
    const { index, layout } = make(`# One\n\nINT. A - DAY\n\nx\n\n# Two\n\nINT. B - DAY\n\nx\n`);
    expect(actStarts(index, layout).map((a) => a.title)).toEqual(['One', 'Two']);
    expect(actStarts(index, layout).every((a) => a.page >= 1)).toBe(true);
  });
  test('none marked is none', () => {
    const { index, layout } = make(`INT. A - DAY\n\nx\n`);
    expect(actStarts(index, layout)).toEqual([]);
  });
});
