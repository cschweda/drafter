import type { Layout } from '@drafter/layout';
import {
  guidePages,
  mostDialogue,
  type PageShare,
  type Scene,
  type SceneIndex,
  topSections,
} from '@drafter/outline';
import { lengthLabel, rowTime } from '../outline/labels';
import type { PacingGuide } from '../settings/settings';
import type { Rates } from './time-format';

// What the Stats tab's Pacing section says (color-by and pacing design §7.2): its summary line, the
// By scene and Dialogue by page tables' cells, and where each guide falls. The numbers are
// `@drafter/outline`'s; this is only how they are written.

/** A dialogue share as a whole percent, or a dash where the page or scene prints nothing. */
export const sharePercent = (share: number | null): string =>
  share === null ? '—' : `${Math.round(share * 100)}%`;

/** "Longest scene: {heading}, {length}. Most dialogue: pages {a} to {b}." (or "No dialogue yet."). */
export function summaryLine(scenes: readonly Scene[], series: PageShare[]): string {
  let longest: Scene | null = null;
  for (const scene of scenes) {
    if (scene.pages && (!longest?.pages || scene.pages.eighths > longest.pages.eighths)) {
      longest = scene;
    }
  }
  const first = longest?.pages
    ? `Longest scene: ${longest.heading || 'Untitled scene'}, ${lengthLabel(longest.pages.eighths)}.`
    : '';
  const window = mostDialogue(series);
  const second = window
    ? `Most dialogue: pages ${window.from} to ${window.to}.`
    : 'No dialogue yet.';
  return first ? `${first} ${second}` : second;
}

export interface SceneRow {
  /** The scene's index in the script's scenes, for going there. */
  at: number;
  heading: string;
  page: string;
  length: string;
  time: string;
  share: string;
}

/** The By scene table: a row per scene that has pages. */
export function sceneRows(
  scenes: readonly Scene[],
  shares: ReadonlyArray<number | null>,
  rates: Rates,
): SceneRow[] {
  return scenes.flatMap((scene, at) =>
    scene.pages
      ? [
          {
            at,
            heading: scene.heading || 'Untitled scene',
            page: String(scene.pages.page),
            length: lengthLabel(scene.pages.eighths),
            time: rowTime(scene.pages.eighths, rates),
            share: sharePercent(shares[at] ?? null),
          },
        ]
      : [],
  );
}

/** The Dialogue by page table: each page's raw share. */
export const pageRows = (series: readonly PageShare[]): Array<{ page: string; share: string }> =>
  series.map((p) => ({ page: String(p.page), share: sharePercent(p.share) }));

/** The marked acts and the page each starts on (a heading above the first page is on page 1). */
export function actStarts(
  index: SceneIndex,
  layout: Layout,
): Array<{ title: string; page: number }> {
  return topSections(index).map((section) => ({
    title: section.title.trim() || 'Untitled act',
    page: Math.max(1, layout.index[section.block]?.page ?? 1),
  }));
}

/**
 * The lines a guide draws. Three and five acts begin with Act I at the left edge; Your acts are the
 * marked ones, by their own titles, and none marked draws none (even when 'yours' is stored).
 */
export function guideLines(
  choice: PacingGuide,
  pages: number,
  acts: ReadonlyArray<{ title: string; page: number }>,
): Array<{ label: string; page: number }> {
  if (choice === 'three' || choice === 'five') {
    return [{ label: 'Act I', page: 1 }, ...guidePages(choice, pages)];
  }
  if (choice === 'yours') return acts.map((a) => ({ label: a.title, page: a.page }));
  return [];
}
