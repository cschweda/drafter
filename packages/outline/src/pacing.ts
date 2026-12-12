import type { Layout, LayoutLine } from '@drafter/layout';
import type { SceneIndex } from './types';

// Pacing (color-by-and-pacing design): how much of each page is dialogue, from the laid-out pages.

/** One body page's dialogue share; null when the page prints no non-blank line. */
export interface PageShare {
  page: number;
  share: number | null;
}

const SPEECH_ROLES = new Set(['character', 'parenthetical', 'dialogue', 'lyric']);

const isBlank = (line: LayoutLine): boolean =>
  line.synthetic === 'blank' || (line.runs.length === 0 && !line.right);

/** Speech: a cue, parenthetical, dialogue, lyric, or a (MORE) / (CONT'D) the engine added. A row holding two (dual dialogue) is one line, by its left side. */
const isSpeech = (line: LayoutLine): boolean =>
  line.synthetic === 'more' || line.synthetic === 'contd' || SPEECH_ROLES.has(line.role);

/**
 * Each body page's share of non-blank printed lines that are speech. The title page is left out.
 * A dual-dialogue row counts once; a speech broken across pages counts its part on each.
 */
export function pacingSeries(layout: Layout): PageShare[] {
  const out: PageShare[] = [];
  for (const page of layout.pages) {
    if (page.number <= 0) continue;
    let all = 0;
    let speech = 0;
    for (const line of page.lines) {
      if (isBlank(line)) continue;
      all++;
      if (isSpeech(line)) speech++;
    }
    out.push({ page: page.number, share: all === 0 ? null : speech / all });
  }
  return out;
}

/** The mean of each page and the pages either side of it (three at most); empty pages are left out of the mean. */
export function smoothed(series: PageShare[]): PageShare[] {
  return series.map((entry, i) => {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - 1); j <= Math.min(series.length - 1, i + 1); j++) {
      const share = series[j]?.share;
      if (share !== null && share !== undefined) {
        sum += share;
        n++;
      }
    }
    return { page: entry.page, share: n === 0 ? null : sum / n };
  });
}

/**
 * Each scene's dialogue share over the printed lines from its first line up to the next scene's,
 * pages and all; null for a scene that prints nothing or has no layout. One pass over the pages.
 */
export function sceneDialogueShare(index: SceneIndex, layout: Layout): Array<number | null> {
  const scenes = index.scenes;
  const out: Array<number | null> = scenes.map(() => null);
  const slot = new Map<number, number>();
  layout.pages.forEach((page, i) => {
    slot.set(page.number, i);
  });
  // A scene's first printed line as (page slot, line), as `layout.index` gives it (0-based, like `page.lines`).
  const starts: Array<{ slot: number; line: number } | null> = scenes.map((scene) => {
    const at = layout.index[scene.block];
    const s = at ? slot.get(at.page) : undefined;
    return at && s !== undefined && at.page > 0 ? { slot: s, line: at.line } : null;
  });
  let current = -1;
  let next = 0;
  const all: number[] = scenes.map(() => 0);
  const speech: number[] = scenes.map(() => 0);
  const after = (s: number, line: number): boolean => {
    const st = starts[next];
    return !!st && (st.slot < s || (st.slot === s && st.line <= line));
  };
  layout.pages.forEach((page, s) => {
    if (page.number <= 0) return;
    page.lines.forEach((line, l) => {
      while (next < scenes.length && (starts[next] === null || after(s, l))) {
        if (starts[next] !== null) current = next;
        next++;
      }
      if (current < 0 || isBlank(line)) return;
      all[current] = (all[current] ?? 0) + 1;
      if (isSpeech(line)) speech[current] = (speech[current] ?? 0) + 1;
    });
  });
  for (let i = 0; i < scenes.length; i++) {
    const n = all[i] ?? 0;
    if (n > 0) out[i] = (speech[i] ?? 0) / n;
  }
  return out;
}

/** How many pages the "Most dialogue" window spans. */
const WINDOW = 5;

/**
 * The 5-page stretch (all pages when fewer than 5) with the highest mean raw share, the earliest
 * on a tie; null when no page has any dialogue. Empty pages count as no dialogue.
 */
export function mostDialogue(series: PageShare[]): { from: number; to: number } | null {
  if (series.length === 0 || !series.some((p) => (p.share ?? 0) > 0)) return null;
  const size = Math.min(WINDOW, series.length);
  let sum = 0;
  for (let i = 0; i < size; i++) sum += series[i]?.share ?? 0;
  let best = sum;
  let from = 0;
  for (let i = size; i < series.length; i++) {
    sum += (series[i]?.share ?? 0) - (series[i - size]?.share ?? 0);
    if (sum > best + 1e-9) {
      best = sum;
      from = i - size + 1;
    }
  }
  return { from: series[from]?.page ?? 1, to: series[from + size - 1]?.page ?? 1 };
}

const GUIDES = {
  three: [0.25, 0.75],
  five: [0.2, 0.4, 0.6, 0.8],
} as const;
const ACT_LABELS = ['Act II', 'Act III', 'Act IV', 'Act V'];

/** Where a three- or five-act guide falls in a script of `pages` pages: the start of each act after the first. */
export function guidePages(
  kind: 'three' | 'five',
  pages: number,
): Array<{ label: string; page: number }> {
  return GUIDES[kind].map((at, i) => ({
    label: ACT_LABELS[i] as string,
    page: Math.max(1, Math.round(pages * at)),
  }));
}
