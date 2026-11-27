# Color by and Pacing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Color the Structure strip by inside/outside, day/night, or thread, and add a Pacing section to the Stats tab (v0.29.0).

**Architecture:** Pure helpers compute each scene's Color-by values (`@drafter/cast`, which owns heading parsing) and the pacing numbers (`@drafter/outline`, from the layout's line roles); the strip and a new Stats section draw them. Both choices are device settings; nothing is written to the script.

**Tech Stack:** TypeScript, Vitest (+ growth tests), Vue 3 / Nuxt 4 with @nuxt/ui, Playwright + axe, pnpm workspace.

**Spec:** `docs/drafter-color-by-and-pacing-design.md` (approved 2026-11-26). Read it first; section numbers below are its.

## Global Constraints

- Branch `pacing` from `origin/staging` (Threads is merged there); own worktree; `pnpm install` first; Playwright on its own `E2E_PORT` (4187) with `--output=<scratch>` whenever another run might be going.
- Device settings beside `structureStrip` in `apps/web/app/settings/settings.ts`: `stripColorBy: 'scene' | 'inside' | 'time' | 'thread'` (default `'scene'`), `pacingGuide: 'none' | 'three' | 'five' | 'yours'` (default `'none'`). Nothing is written to the script by either.
- Copy (exact): "Color by", "Scene color", "Inside or outside", "Day or night", "Thread", "Color the strip by…", "Color by: {choice}", "Inside", "Outside", "Both", "None", "Day", "Night", "Other", "No thread", "Pacing", "Guides", "None", "Three acts", "Five acts", "Your acts", "A guide, not a rule.", "Mark acts with # to see them here.", "Act I"… "Act V", "Longest scene: {heading}, {length}. Most dialogue: pages {a} to {b}.", "No dialogue yet.", "Pacing waits for the pages.", "No scenes yet. Each scene heading you write shows here.", "Dialogue by page", table headers "Scene", "Page", "Length", "Time", "Dialogue share".
- Dialogue share: non-blank printed lines whose role is `character`, `parenthetical`, `dialogue`, `lyric`, or a synthetic `more`/`contd` line, over all non-blank body lines of the page; a row with a `right` (dual dialogue) counts once.
- Guides at shares of the page count: Three acts 25%, 75%; Five acts 20%, 40%, 60%, 80%; Your acts at the marked acts' start pages, labeled with their titles.
- "Most dialogue": the 5-page window (all pages when fewer than 5) with the highest mean raw share, ties to the earliest.
- Stage play (`template.id === 'stage-play-standard'`): Inside or outside and Day or night not offered; a stored choice of either shows Scene color. Pacing is shown for plays. Not shown for novels or Markdown.
- Colors: tokens with light and dark values, ≥ 3:1 against the strip/page background, added to `apps/web/app/stats/chart-colors.ts` (`CHART_TOKENS`) and its contrast test; Night darker than Day in both themes.
- Budgets by growth (n and 4n, growth under 8): `colorValues` and `pacingSeries` at 120 and 480 pages. No long task while typing with the strip or Pacing shown.
- Every new surface: keyboard, both themes, phone, axe.

## Review Focus

1. **A stage play whose device setting is "Day or night"** (set on a screenplay): the strip shows Scene color with no legend, and the menu offers only Scene color and Thread. (Task 2 e2e.)
2. **A script whose pages aren't laid out yet:** Pacing says "Pacing waits for the pages." and draws nothing; Color by still works (it reads headings). (Task 4 e2e.)
3. **Dual dialogue and a speech that breaks across pages:** each row counts once, and both pages count their part. (Task 3 unit.)
4. **"Your acts" on a script that marks none:** the option is disabled with "Mark acts with # to see them here."; a stored `'yours'` draws no lines. (Task 4 e2e + unit.)
5. **A scene in five threads, 4 px wide in the strip:** five bands still render (each at least 1 px), and its name lists all five. (Task 2 e2e.)

---

### Task 1: Color-by values

**Files:**
- Create: `packages/cast/src/color-by.ts`
- Modify: `packages/cast/src/index.ts`, `apps/web/app/settings/settings.ts` (both settings), its tests
- Test: `packages/cast/test/color-by.test.ts`, `packages/cast/test/color-by.scaling.test.ts`

**Interfaces:**
- Consumes: `insideOf(heading)`, `dayOrNight(text, prefix)` (`packages/cast/src/place.ts`), `SceneIndex` / `Scene.threads` / `normalizeLabel`.
- Produces: `type ColorBy = 'scene' | 'inside' | 'time' | 'thread'`; `colorValues(index: SceneIndex, by: Exclude<ColorBy, 'scene'>): string[][]` — per scene, in scene order: `['inside' | 'outside' | 'both' | 'none']`, `['day' | 'night' | 'other']`, or the scene's thread keys (normalized, in the scene's label order; `[]` for none). Settings `stripColorBy`, `pacingGuide` as in Global Constraints.

- [ ] **Step 1: Failing tests**

```ts
test('inside or outside from the heading', () => {
  expect(colorValues(idx('INT. A - DAY', 'EXT. B - NIGHT', 'INT./EXT. C - DAY', 'A ROOM'), 'inside'))
    .toEqual([['inside'], ['outside'], ['both'], ['none']]);
});
test('day, night, or other', () => {
  expect(colorValues(idx('INT. A - DAY', 'EXT. B - NIGHT - CONTINUOUS', 'INT. C - DUSK', 'INT. D'), 'time'))
    .toEqual([['day'], ['night'], ['other'], ['other']]);
});
test('a scene's threads, normalized, in its own order', () => {
  expect(colorValues(idxWith('[[Thread: B, a]]', ''), 'thread')).toEqual([['b', 'a'], []]);
});
test('settings default to scene color and no guide, and refuse junk', () => { /* stripColorBy 'scene', pacingGuide 'none'; 'x' falls back */ });
```

- [ ] **Step 2: Run** `pnpm --filter @drafter/cast test` — FAIL.
- [ ] **Step 3: Implement** in `color-by.ts`; settings validated like `outlineView`.
- [ ] **Step 4: Run** cast tests + growth test + `pnpm --filter @drafter/web exec vitest run test/settings*.test.ts` — PASS.
- [ ] **Step 5: Commit** `feat(cast): what a scene shows in each Color by`

### Task 2: Color by on the strip

**Files:**
- Create: `apps/web/app/strip/color-by.ts` (keys → token, words; the legend model), `apps/web/app/components/StripLegend.vue`
- Modify: `apps/web/app/components/StructureStrip.vue` (block fill/bands, `blockName` value suffix, the block menu's Color by submenu, legend below), `apps/web/app/strip/labels.ts`, `apps/web/app/stats/chart-colors.ts` (+ contrast test), the palette commands (View group: `strip-color-by`, "Color the strip by…", search words "map", "script map")
- Test: `apps/web/test/strip-color-by.test.ts`, `apps/web/e2e/strip.spec.ts` (existing; extend) or a new `apps/web/e2e/color-by.spec.ts`

**Interfaces:**
- Consumes: Task 1; `useThreads()` (`info`, `hold`) for thread colors and names.
- Produces: `legendOf(values: string[][], by: ColorBy, info: ThreadInfo[]): { key: string; words: string; token: string }[]` (only values in use, in a fixed order: inside, outside, both, none / day, night, other / threads by first appearance then "No thread").

Design §7.1 exactly: a block with several values is split into equal horizontal bands (each ≥ 1 px tall); the legend row shows only when Color by isn't Scene color and starts with the button "Color by: {choice}" that opens the same radio choice; each scene block's accessible name gains ", inside" / ", night" / ", threads A and C" / ", no thread"; plays don't offer inside/time and show Scene color if one is stored; the threads session is held only while the strip is shown with Color by Thread.

- [ ] **Step 1: Failing tests:** unit for `legendOf` and the name suffixes; e2e (Chromium, then the four other projects once): choose "Day or night" from a block's menu → legend "Day", "Night" visible, a night scene's block name ends ", night"; the choice survives reload; the palette command works; the legend button reopens the choice; Review Focus 1 and 5; axe on the strip with the legend in both themes at both widths.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(web): Color by on the Structure strip`

### Task 3: Pacing numbers

**Files:**
- Create: `packages/outline/src/pacing.ts`, `packages/outline/src/acts.ts` (move `topSections` here from `packages/story-atlas/src/stage.ts`; story-atlas re-imports it, its tests stay green)
- Modify: `packages/outline/src/index.ts`, `packages/story-atlas/src/stage.ts`
- Test: `packages/outline/test/pacing.test.ts`, `packages/outline/test/pacing.scaling.test.ts`

**Interfaces:**
- Produces:

```ts
interface PageShare { page: number; share: number | null }   // null: no non-blank lines
function pacingSeries(layout: Layout): PageShare[]           // body pages only (not the title page)
function smoothed(series: PageShare[]): PageShare[]          // mean of the page and its neighbours, 3 pages
function sceneDialogueShare(index: SceneIndex, layout: Layout): Array<number | null> // per scene
function mostDialogue(series: PageShare[]): { from: number; to: number } | null      // null when no dialogue
function guidePages(kind: 'three' | 'five', pages: number): Array<{ label: string; page: number }>
function topSections(index: SceneIndex): Section[]           // moved, unchanged
```

- [ ] **Step 1: Failing tests:** a page of only action → 0; a page of only speeches (cue, parenthetical, dialogue) → 1; blank lines ignored; a dual-dialogue row counts once; a speech broken across a page (MORE/CONT'D) counts on both pages; `mostDialogue` picks the 5-page window with the highest mean, earliest on ties, all pages under 5, null with no dialogue; `guidePages('three', 120)` → `[{ 'Act II', 30 }, { 'Act III', 90 }]` (round to the nearest page, at least 1), five acts at 24/48/72/96; growth test at 120/480 pages.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS); story-atlas tests still pass.
- [ ] **Step 5: Commit** `feat(outline): the pacing numbers and the act finder`

### Task 4: The Pacing section

**Files:**
- Create: `apps/web/app/components/StatsPacing.vue`, `apps/web/app/stats/pacing-labels.ts` (summary and table text)
- Modify: `apps/web/app/components/StatsPane.vue` (section + its link in the section list), `apps/web/app/stats/chart-colors.ts` (bar/line/guide tokens if not already there)
- Test: `apps/web/test/pacing-labels.test.ts`, `apps/web/e2e/pacing.spec.ts`

**Interfaces:**
- Consumes: Task 3; `pacingGuide` setting; the Outline's page-rate time (`rowTime` in `apps/web/app/outline/labels.ts`) and `lengthLabel`; `topSections` for Your acts; how StatsPane gets the layout and holds the session (follow the Character-by-scene section).

Design §7.2 exactly: chart (SVG, `aria-hidden`) with bars per scene along the page axis and the strip's ruler, the smoothed line, guide lines labeled with page; the summary sentence; the Guides menu (radio: None, Three acts, Five acts, Your acts — disabled with its reason when no acts are marked — and the line "A guide, not a rule."); the By-scene table (Scene button → goes there, Page, Length, Time, Dialogue share as a whole percent or "—"); the "Dialogue by page" disclosure with its table; the empty and waiting states; the phone layout; scripts and plays only.

- [ ] **Step 1: Failing tests:** unit for the summary copy (including "No dialogue yet." and a script under 5 pages) and the table cells; e2e (Chromium, then the four other projects once): the section appears in Stats for a screenplay and a play, not a novel; the summary text on the sample; a guide choice draws its labeled lines and survives reload; Your acts on a script with `#` acts labels them by title; Review Focus 2 and 4; a table row's scene button puts the cursor in that scene; the disclosure opens the per-page table; axe in both themes at both widths; a "long task" e2e: typing for 5 s with Pacing shown has no task over 50 ms (named so CI skips it).
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit** `feat(web): Pacing in the Stats tab`

### Task 5: Docs and the record

**Files:**
- Modify: the Structure strip's help text and the Stats help (find the help pages that describe them; add Color by and Pacing), `apps/web/app/whats-new/entries.ts` (one entry: version '0.29.0', kind 'New', title "Color the strip, and see the script's pacing", link to the Stats/strip help; no banner — Threads carries the release's banner), `CHANGELOG.md` `[Unreleased]` → Added, `docs/DEFERRED.md` (remove the Color by and pacing lines Threads left; add "Pacing for novels" and any minors), `docs/DECISIONS.md` (the builder's calls from design §8 and measured times), `docs/drafter-seeing-the-script-design.md` (a line: §7 and §8.1 are replaced by this design), README and docs/ROADMAP.md (v0.29.0 is "Threads, Color by, and pacing"; Next moves to the Workbook)
- Test: `apps/web/test/whats-new.test.ts`, the docs e2e and links tests

- [ ] **Step 1:** write the docs and record; run `pnpm check`, the web unit tests, and the docs/help e2e (Chromium) — PASS.
- [ ] **Step 2: Commit** `docs: Color by and pacing, in the help and the record` (no push; the controller runs the gates and the PR after the final review).
