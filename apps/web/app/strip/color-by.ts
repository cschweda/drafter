import type { ColorBy } from '@drafter/cast';
import { SCENE_SWATCH } from '@drafter/notes';
import type { ThreadInfo } from '@drafter/outline';

// What the Structure strip's Color by says and draws (color-by and pacing design §7.1): the four
// choices, the colors and words of each value, the legend, and the words a block's name gains.
// `colorValues` (in @drafter/cast) gives the value keys of each scene; this gives them meaning.

export interface ColorChoice {
  value: ColorBy;
  words: string;
}

/** The four choices, in the order the menus list them. */
export const COLOR_BY_CHOICES: readonly ColorChoice[] = [
  { value: 'scene', words: 'Scene color' },
  { value: 'inside', words: 'Inside or outside' },
  { value: 'time', words: 'Day or night' },
  { value: 'thread', words: 'Thread' },
];

/** A stage play's scenes are `##` sections with no INT./EXT. heading: no place or time to offer. */
export const choicesFor = (isPlay: boolean): readonly ColorChoice[] =>
  isPlay
    ? COLOR_BY_CHOICES.filter((c) => c.value === 'scene' || c.value === 'thread')
    : COLOR_BY_CHOICES;

/** What the strip is colored by: a play with a stored place or time shows Scene color. */
export const effectiveColorBy = (stored: ColorBy, isPlay: boolean): ColorBy =>
  isPlay && (stored === 'inside' || stored === 'time') ? 'scene' : stored;

/** The words of a choice, for "Color by: {choice}". */
export const choiceWords = (by: ColorBy): string =>
  COLOR_BY_CHOICES.find((c) => c.value === by)?.words ?? 'Scene color';

/** The key `colorValues` gives no thread is no key at all; the legend and the fill give it this one. */
const NO_THREAD = '';

/** Each fixed value: its legend words, the token that colors it (`CHART_TOKENS`), its fixed order. */
const FIXED: Record<'inside' | 'time', readonly { key: string; words: string; token: string }[]> = {
  inside: [
    { key: 'inside', words: 'Inside', token: '--place-inside' },
    { key: 'outside', words: 'Outside', token: '--place-outside' },
    { key: 'both', words: 'Both', token: '--place-both' },
    { key: 'none', words: 'None', token: '--place-none' },
  ],
  time: [
    { key: 'day', words: 'Day', token: '--time-day' },
    { key: 'night', words: 'Night', token: '--time-night' },
    { key: 'other', words: 'Other', token: '--time-other' },
  ],
};

export interface LegendEntry {
  key: string;
  words: string;
  /** A CSS color: `var(--token)` for a fixed value, the thread's own color for a thread. */
  token: string;
}

const NO_THREAD_ENTRY: LegendEntry = {
  key: NO_THREAD,
  words: 'No thread',
  token: 'var(--thread-none)',
};

const keyed = new WeakMap<readonly ThreadInfo[], Map<string, ThreadInfo>>();
/**
 * The threads by key, made once for each list: looking each key up with `find` cost the threads
 * times the labels on every draw of the strip (red/blue audit of 14 December 2026, B8).
 */
function byKey(info: readonly ThreadInfo[]): Map<string, ThreadInfo> {
  let map = keyed.get(info);
  if (!map) {
    map = new Map(info.map((t) => [t.key, t]));
    keyed.set(info, map);
  }
  return map;
}

/** The thread's legend entry: its label and name, in its Threads color. */
function threadEntry(key: string, info: readonly ThreadInfo[]): LegendEntry {
  const found = byKey(info).get(key);
  if (!found) return { key, words: key, token: 'var(--thread-none)' };
  return {
    key,
    words: found.name ? `${found.label} · ${found.name}` : found.label,
    token: SCENE_SWATCH[found.color],
  };
}

/** The entry for one value key of a Color by. */
export function entryOf(
  key: string,
  by: Exclude<ColorBy, 'scene'>,
  info: readonly ThreadInfo[],
): LegendEntry {
  if (by === 'thread') return key === NO_THREAD ? NO_THREAD_ENTRY : threadEntry(key, info);
  const fixed =
    FIXED[by].find((v) => v.key === key) ?? (FIXED[by].at(-1) as LegendEntry & { token: string });
  return { key: fixed.key, words: fixed.words, token: `var(${fixed.token})` };
}

/**
 * The legend: each value in use, once, as a swatch's color and its words. Places and times in
 * their fixed order; threads by first appearance, then "No thread".
 */
export function legendOf(
  values: readonly (readonly string[])[],
  by: Exclude<ColorBy, 'scene'>,
  info: readonly ThreadInfo[],
): LegendEntry[] {
  const used = new Set<string>();
  let none = false;
  for (const scene of values) {
    if (scene.length === 0) none = true;
    for (const key of scene) used.add(key);
  }
  if (by === 'thread') {
    const entries = [...used].map((key) => entryOf(key, by, info));
    return none ? [...entries, NO_THREAD_ENTRY] : entries;
  }
  return FIXED[by].filter((v) => used.has(v.key)).map((v) => entryOf(v.key, by, info));
}

/** The bands of a scene block: one entry per value, or the no-thread tone for none. */
export const bandsOf = (
  keys: readonly string[],
  by: Exclude<ColorBy, 'scene'>,
  info: readonly ThreadInfo[],
): LegendEntry[] => (keys.length === 0 ? [NO_THREAD] : keys).map((key) => entryOf(key, by, info));

/** "A", "A and B", "A, B and C". */
const list = (words: readonly string[]): string =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** What a scene block's accessible name gains: ", inside", ", night", ", threads A and C". */
export function valueSuffix(
  keys: readonly string[],
  by: Exclude<ColorBy, 'scene'>,
  info: readonly ThreadInfo[],
): string {
  if (by === 'thread') {
    if (keys.length === 0) return 'no thread';
    const labels = keys.map((key) => byKey(info).get(key)?.label ?? key);
    return `${keys.length === 1 ? 'thread' : 'threads'} ${list(labels)}`;
  }
  const key = keys[0] ?? '';
  if (by === 'inside') {
    return key === 'both'
      ? 'both inside and outside'
      : key === 'none'
        ? 'no inside or outside'
        : key;
  }
  return key === 'other' ? 'other time' : key;
}
