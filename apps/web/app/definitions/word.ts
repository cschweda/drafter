import type { EditorState } from '@codemirror/state';
import { lookupWord, MAX_LOOKUP_TEXT } from '../workers/definitions-compute';

// The word Look up means (definitions design §7.5): the selection, when it is a word or a short
// phrase ("bill of fare"); else the word at (or just before) `at`, the cursor or a right-click.

/** The selection's text when it is one word or a phrase worth looking up; else the word at `at`. */
export function wordToLookUp(state: EditorState, at = state.selection.main.head): string | null {
  const { from, to } = state.selection.main;
  if (from !== to && to - from <= 64 && at >= from && at <= to) {
    const picked = lookupWord(state.sliceDoc(from, to).trim().replace(POSSESSIVE, ''));
    if (picked) return picked;
  }
  const range = wordAt(state, at) ?? (at > 0 ? wordAt(state, at - 1) : null);
  if (!range) return null;
  let start = range.from;
  let end = range.to;
  // The editor's word stops at an apostrophe, so "don't" came out as "don" and "o'clock" as
  // "clock". An apostrophe with a word on each side joins them.
  for (let before = joined(state, start - 1); before; before = joined(state, start - 1))
    start = before.from;
  for (let after = joined(state, end); after; after = joined(state, end)) end = after.to;
  // A "word" of thousands of characters is no word: refused before it is read out of the text.
  if (end - start > MAX_LOOKUP_TEXT) return null;
  // A possessive is looked up as its noun: "Mara's" is "Mara".
  return lookupWord(state.sliceDoc(start, end).replace(POSSESSIVE, ''));
}

const APOSTROPHE = /['’]/;
const POSSESSIVE = /['’]s$/i;

/** The editor's word at `at`, when it has a letter in it; else null. */
function wordAt(state: EditorState, at: number) {
  const range = state.wordAt(at);
  return range && /\p{L}/u.test(state.sliceDoc(range.from, range.to)) ? range : null;
}

/** The words on both sides of the apostrophe at `at`, as one range; null when it joins nothing. */
function joined(state: EditorState, at: number) {
  if (at < 1 || !APOSTROPHE.test(state.sliceDoc(at, at + 1))) return null;
  const before = wordAt(state, at - 1);
  const after = wordAt(state, at + 1);
  return before && after && before.to === at && after.from === at + 1
    ? { from: before.from, to: after.to }
    : null;
}
