// The colors of the Stats tab's charts (seeing-the-script design §8.2), a value for each theme:
// the character-by-scene grid's four shades (1, 2–3, 4–6, and 7 or more speeches) and the text
// drawn on them, the Structure strip's Color by colors (places, times, no thread), and, with
// pacing, the pacing chart's. The values are Drafter's own, chosen for the
// pane's background (`--bg`): each shade at least 3:1 against it, as a graphic, and the grid's
// text at least 4.5:1 on every shade, which test/chart-colors.test.ts checks, with the
// stylesheet (`assets/css/tokens.css`) holding the same values. The shade only repeats the
// number in the cell, so color is never the only signal. More speeches are darker on the light
// theme and brighter on the dark one.

export const CHART_TOKENS: Record<'light' | 'dark', Record<string, string>> = {
  light: {
    '--grid-shade-1': '#3f7a9e',
    '--grid-shade-2': '#2c6489',
    '--grid-shade-3': '#1d4c6e',
    '--grid-shade-4': '#123650',
    '--grid-ink': '#ffffff',
    '--place-inside': '#a35a00',
    '--place-outside': '#2f7d4f',
    '--place-both': '#7a4fa3',
    '--place-none': '#6b7280',
    '--time-day': '#a8740a',
    '--time-night': '#2b3a67',
    '--time-other': '#707683',
    '--thread-none': '#6b7280',
    '--pace-bar': '#3f7a9e',
    '--pace-line': '#a35a00',
    '--pace-guide': '#6b7280',
  },
  dark: {
    '--grid-shade-1': '#6fa8c8',
    '--grid-shade-2': '#8cc0dc',
    '--grid-shade-3': '#acd6ec',
    '--grid-shade-4': '#d3ecf8',
    '--grid-ink': '#0f1013',
    '--place-inside': '#e0a458',
    '--place-outside': '#6fcf97',
    '--place-both': '#b78be6',
    '--place-none': '#9aa1ad',
    '--time-day': '#f2c94c',
    '--time-night': '#5b78c7',
    '--time-other': '#9aa1ad',
    '--thread-none': '#9aa1ad',
    '--pace-bar': '#6fa8c8',
    '--pace-line': '#e0a458',
    '--pace-guide': '#9aa1ad',
  },
};
