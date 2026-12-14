import type { SceneIndex, Section } from './types';

/** A heading that names an act: "Act One", "ACT 2: …"; never "Actors". */
const ACT_HEADING = /^act\b/i;

/**
 * The acts, only as the writer marks them ("Maybe be cautious in dividing into acts until more is
 * written or the acts are specified"): the `#` sections, in order; else the sections whose heading
 * starts "Act" (at the shallowest depth they use). Sequences at `##` alone are no acts, and a
 * play of scenes with no act marked is one run.
 */
export function topSections(index: SceneIndex): Section[] {
  const top = index.sections.filter((s) => s.depth === 1);
  if (top.length > 0) return top;
  const named = index.sections.filter((s) => ACT_HEADING.test(s.title.trim()));
  if (named.length === 0) return [];
  // A loop, not a spread: 130,000 act headings overflowed the call stack (red/blue audit of 14
  // December 2026, B10).
  const depth = named.reduce((least, s) => Math.min(least, s.depth), Number.POSITIVE_INFINITY);
  return named.filter((s) => s.depth === depth);
}
