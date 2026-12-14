import { parse } from '@drafter/fountain';
import { paginate } from '@drafter/layout';
import { describe, expect, test } from 'vitest';
import {
  guidePages,
  mostDialogue,
  type PageShare,
  pacingSeries,
  sceneDialogueShare,
  sceneIndex,
  smoothed,
  topSections,
} from '../src';
import { screenplay } from './helpers';

const lay = (text: string) => {
  const doc = parse(text);
  return { doc, layout: paginate(doc, screenplay) };
};

describe('pacingSeries', () => {
  test('a page of only action has no dialogue', () => {
    const { layout } = lay(`INT. ROOM - DAY\n\nHe waits.\n\nShe waits.\n`);
    expect(pacingSeries(layout).map((p) => p.share)).toEqual([0]);
  });

  test('a page of only speeches is all dialogue; blank lines are ignored', () => {
    const { layout } = lay(`BOB\n(quietly)\nHello there.\n\nANN\nHi.\n`);
    expect(pacingSeries(layout)).toEqual([{ page: 1, share: 1 }]);
  });

  test('the title page is left out', () => {
    const { layout } = lay(`Title: T\n\nINT. ROOM - DAY\n\nHe waits.\n`);
    expect(layout.pages[0]?.number).toBe(0);
    expect(pacingSeries(layout).map((p) => p.page)).toEqual([1]);
  });

  test('a page with no printed lines has a null share', () => {
    const { layout: real } = lay(`INT. ROOM - DAY\n\nHe waits.\n`);
    // The same page, with nothing printed on it.
    const layout = {
      ...real,
      pages: real.pages.map((page) => ({
        ...page,
        lines: page.lines.map((line) => ({ ...line, runs: [], right: undefined })),
      })),
    };
    const series = pacingSeries(layout);
    expect(series).toHaveLength(1);
    expect(series[0]?.share).toBeNull();
  });

  test('a dual-dialogue row counts once', () => {
    const plain = lay(`BOB\nHello.\n\nANN\nHi.\n\nHe waits.\n`);
    const dual = lay(`BOB\nHello.\n\nANN ^\nHi.\n\nHe waits.\n`);
    const nonBlank = (l: ReturnType<typeof lay>['layout']) =>
      l.pages[0]?.lines.filter((x) => x.runs.length > 0 || x.right).length ?? 0;
    const p = pacingSeries(plain.layout)[0]?.share as number;
    const d = pacingSeries(dual.layout)[0]?.share as number;
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThan(1);
    // the dual page has fewer rows than the plain one, and each row is one count
    expect(nonBlank(dual.layout)).toBeLessThan(nonBlank(plain.layout));
    const rows = dual.layout.pages[0]?.lines.filter((x) => x.runs.length > 0 || x.right) ?? [];
    const speech = rows.filter((r) =>
      ['character', 'parenthetical', 'dialogue', 'lyric'].includes(r.role),
    );
    expect(d).toBeCloseTo(speech.length / rows.length, 10);
    expect(p).toBeGreaterThan(0);
  });

  test('a speech broken across a page counts on both pages', () => {
    const long = Array.from({ length: 70 }, (_, i) => `Sentence number ${i} goes on and on.`).join(
      ' ',
    );
    const { layout } = lay(`BOB\n${long}\n`);
    const series = pacingSeries(layout);
    expect(series.length).toBeGreaterThan(1);
    expect(layout.pages.some((p) => p.lines.some((l) => l.synthetic === 'more'))).toBe(true);
    expect(series[0]?.share).toBe(1);
    expect(series[1]?.share).toBe(1);
  });
});

describe('smoothed', () => {
  const s = (...v: Array<number | null>): PageShare[] =>
    v.map((share, i) => ({ page: i + 1, share }));
  test('averages a page and its neighbours', () => {
    const got = smoothed(s(0, 0.6, 0, 0)).map((p) => p.share as number);
    [0.3, 0.2, 0.2, 0].forEach((v, k) => {
      expect(got[k]).toBeCloseTo(v, 10);
    });
  });
  test('ignores empty pages in the mean; all empty stays null', () => {
    expect(smoothed(s(null, 1, null)).map((p) => p.share)).toEqual([1, 1, 1]);
    expect(smoothed(s(null, null)).map((p) => p.share)).toEqual([null, null]);
  });
});

describe('mostDialogue', () => {
  const s = (...v: Array<number | null>): PageShare[] =>
    v.map((share, i) => ({ page: i + 1, share }));
  test('picks the 5-page window with the highest mean', () => {
    const series = s(0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0);
    expect(mostDialogue(series)).toEqual({ from: 7, to: 11 });
  });
  test('ties go to the earliest window', () => {
    expect(mostDialogue(s(1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1))).toEqual({ from: 1, to: 5 });
  });
  test('fewer than 5 pages is all of them', () => {
    expect(mostDialogue(s(0, 0.5, 0))).toEqual({ from: 1, to: 3 });
  });
  test('null with no dialogue', () => {
    expect(mostDialogue(s(0, 0, null, 0, 0, 0))).toBeNull();
    expect(mostDialogue([])).toBeNull();
  });
});

describe('guidePages', () => {
  test('three acts at a quarter and three quarters', () => {
    expect(guidePages('three', 120)).toEqual([
      { label: 'Act II', page: 30 },
      { label: 'Act III', page: 90 },
    ]);
  });
  test('five acts', () => {
    expect(guidePages('five', 120)).toEqual([
      { label: 'Act II', page: 24 },
      { label: 'Act III', page: 48 },
      { label: 'Act IV', page: 72 },
      { label: 'Act V', page: 96 },
    ]);
  });
  test('rounds to the nearest page, at least 1', () => {
    expect(guidePages('three', 5)).toEqual([
      { label: 'Act II', page: 1 },
      { label: 'Act III', page: 4 },
    ]);
    expect(guidePages('three', 1).every((g) => g.page >= 1)).toBe(true);
  });
});

describe('sceneDialogueShare', () => {
  test('one share per scene, null for a scene with no lines', () => {
    const { doc, layout } = lay(
      `INT. A - DAY\n\nHe waits.\n\nINT. B - DAY\n\nBOB\nHello.\n\nINT. C - DAY\n\nBOB\nHi.\n\nHe waits.\n`,
    );
    const index = sceneIndex(doc, screenplay, layout);
    const shares = sceneDialogueShare(index, layout);
    expect(shares).toHaveLength(3);
    // heading lines count as non-dialogue, so A has none and B has two of three
    expect(shares[0]).toBe(0);
    expect(shares[1]).toBeCloseTo(2 / 3, 10);
    expect(shares[2]).toBeCloseTo(2 / 4, 10);
  });
  test('a scene that runs over a page counts the lines of both pages', () => {
    const body = Array.from({ length: 30 }, (_, i) => `BOB\nLine ${i}.`).join('\n\n');
    const { doc, layout } = lay(`INT. A - DAY\n\n${body}\n`);
    const index = sceneIndex(doc, screenplay, layout);
    expect(layout.pages.filter((p) => p.number > 0).length).toBeGreaterThan(1);
    const [share] = sceneDialogueShare(index, layout);
    expect(share).toBeGreaterThan(0.9);
    expect(share).toBeLessThan(1);
  });
});

describe('sceneDialogueShare line base', () => {
  // layout.index lines are 0-based, so a scene's first line is exactly index[block].line: with no
  // blank line between two scenes, the heading is the new scene's and the line above stays the old one's.
  test('a scene’s heading line belongs to it, not to the scene above', () => {
    const { doc, layout } = lay(`INT. A - DAY\n\nBOB\nHi.\n\nINT. B - DAY\n\nHe waits.\n`);
    const index = sceneIndex(doc, screenplay, layout);
    const b = index.scenes[1] as (typeof index.scenes)[number];
    const at = layout.index[b.block] as { page: number; line: number };
    const page = layout.pages.find((p) => p.number === at.page) as (typeof layout.pages)[number];
    expect(page.lines[at.line]?.blockIndex).toBe(b.block);
    // Take out the blank lines above B's heading (a heading has two).
    let from = at.line;
    while (from > 0 && page.lines[from - 1]?.synthetic === 'blank') from--;
    const gap = at.line - from;
    expect(gap).toBeGreaterThan(0);
    const lines = [...page.lines.slice(0, from), ...page.lines.slice(at.line)];
    const tight = {
      ...layout,
      pages: layout.pages.map((p) => (p === page ? { ...p, lines } : p)),
      index: layout.index.map((x, i) => (i >= b.block ? { ...x, line: x.line - gap } : x)),
    };
    const [a, bShare] = sceneDialogueShare(index, tight);
    expect(a).toBeCloseTo(2 / 3, 10);
    expect(bShare).toBe(0);
  });
});

describe('topSections', () => {
  test('is the # sections', () => {
    const { doc, layout } = lay(`# One\n\nINT. A - DAY\n\nx\n\n# Two\n\nINT. B - DAY\n\nx\n`);
    expect(topSections(sceneIndex(doc, screenplay, layout)).map((s) => s.title)).toEqual([
      'One',
      'Two',
    ]);
  });
});

// Red/blue audit of 14 December 2026, B10: the depths were spread into Math.min.
describe('topSections on a script of very many act headings', () => {
  test('answers, where a spread overflowed the call stack', () => {
    const sections = Array.from({ length: 200_000 }, (_, i) => ({
      depth: 2,
      title: `Act ${i + 1}`,
    }));
    const index = { sections } as unknown as Parameters<typeof topSections>[0];
    expect(topSections(index)).toHaveLength(200_000);
  });
});
