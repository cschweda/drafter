import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { contrast } from '../app/compare/colors';
import { CHART_TOKENS } from '../app/stats/chart-colors';
import { themeTokens } from './css-tokens';

// The grid's shades (seeing-the-script design §8.2): each at least 3:1 against the page it is
// drawn on (a graphic), with the grid's text at least 4.5:1 on every one, in both themes.
const css = readFileSync(new URL('../app/assets/css/tokens.css', import.meta.url), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
/** The six-digit colors of every block whose selector list holds `selector` exactly. */
function block(selector: string): Record<string, string> {
  const found = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, list]) =>
    (list as string).split(',').some((part) => part.trim() === selector),
  );
  if (found.length === 0) throw new Error(`tokens.css has no ${selector} block`);
  return Object.fromEntries(
    found.flatMap(([, , body]) =>
      [...(body as string).matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map(
        ([, token, value]) => [token, value],
      ),
    ),
  );
}
const THEMES = ['light', 'dark'] as const;
const SHADES = ['--grid-shade-1', '--grid-shade-2', '--grid-shade-3', '--grid-shade-4'];
/** The Stats tab is drawn on the pane's background, or on the surface beside it (fresh look). */
const pages = { light: themeTokens('light'), dark: themeTokens('dark') };
const SURFACES = ['--bg', '--surface'];

describe('the grid’s colors', () => {
  test.each(THEMES)('grid text on every shade is at least 4.5:1 (%s)', (theme) => {
    const t = CHART_TOKENS[theme];
    const short = SHADES.filter((s) => contrast(t['--grid-ink'] as string, t[s] as string) < 4.5);
    expect(short).toEqual([]);
  });

  test.each(THEMES)('each shade is at least 3:1 against the page (%s)', (theme) => {
    const t = CHART_TOKENS[theme];
    const short = SURFACES.flatMap((bg) =>
      SHADES.filter((s) => contrast(t[s] as string, pages[theme][bg] as string) < 3).map(
        (s) => `${s} on ${bg}`,
      ),
    );
    expect(short).toEqual([]);
  });

  test('the stylesheet holds the same values', () => {
    const sheet = { light: block('.light'), dark: block('.dark') };
    for (const theme of THEMES) {
      for (const [token, value] of Object.entries(CHART_TOKENS[theme]))
        expect(sheet[theme][token]?.toLowerCase(), `${token} (${theme})`).toBe(value);
    }
    expect(Object.keys(CHART_TOKENS.light).sort()).toEqual(Object.keys(CHART_TOKENS.dark).sort());
  });
});

// The Structure strip's Color by colors (color-by and pacing design §7.1): each at least 3:1 against
// the strip (`--surface`) and the page behind it (`--bg`), Night darker than Day in both themes.
const COLOR_BY = [
  '--place-inside',
  '--place-outside',
  '--place-both',
  '--place-none',
  '--time-day',
  '--time-night',
  '--time-other',
  '--thread-none',
];
/** Relative luminance, WCAG's. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('the strip’s Color by colors', () => {
  test.each(THEMES)('each is at least 3:1 against the strip and the page (%s)', (theme) => {
    const t = CHART_TOKENS[theme];
    const short = SURFACES.flatMap((bg) =>
      COLOR_BY.filter((s) => contrast(t[s] as string, pages[theme][bg] as string) < 3).map(
        (s) => `${s} on ${bg}`,
      ),
    );
    expect(COLOR_BY.filter((s) => !t[s])).toEqual([]);
    expect(short).toEqual([]);
  });

  test.each(THEMES)('Night is darker than Day (%s)', (theme) => {
    const t = CHART_TOKENS[theme];
    expect(luminance(t['--time-night'] as string)).toBeLessThan(
      luminance(t['--time-day'] as string),
    );
  });
});

// The Pacing chart's bars, line, and guide lines (color-by and pacing design §7.2): graphics, each at
// least 3:1 against the page and the surface beside it, the bars and the line told apart by more than hue.
const PACING = ['--pace-bar', '--pace-line', '--pace-guide'];

describe('the Pacing chart’s colors', () => {
  test.each(THEMES)('each is at least 3:1 against the page and the surface (%s)', (theme) => {
    const t = CHART_TOKENS[theme];
    const short = SURFACES.flatMap((bg) =>
      PACING.filter((s) => contrast(t[s] as string, pages[theme][bg] as string) < 3).map(
        (s) => `${s} on ${bg}`,
      ),
    );
    expect(PACING.filter((s) => !t[s])).toEqual([]);
    expect(short).toEqual([]);
  });
});
