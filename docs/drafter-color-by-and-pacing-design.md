# Color by and pacing (design)

Status: drafted 2026-11-26 for v0.29.0, from the maintainer's "Your recommendation" and "Yes"; checked by a builder's read, whose questions were all settled as my calls (§9); approved by the maintainer the same day ("Yes approve").

This replaces §7 (the script map) and §8.1 (the pacing view) of the [seeing-the-script design](drafter-seeing-the-script-design.md), written 30 October before Threads. Threads (the [threads design](drafter-threads-design.md)) already shows where each plot thread is, so this design keeps to what Threads doesn't: the shape of the script's places and times on the strip, and its rhythm in Stats.

## 1. Intent

The maintainer asked for my recommendation and approved it as written:

1. **Color by** on the Structure strip (scripts): Scene color (the default, as now), Inside or outside, Day or night, and Thread. A legend names every color in words. Remembered on the device.
2. **Pacing**, a new section of the Stats tab (scripts): each scene's length as bars along the pages, a line for the share of each page that is dialogue, a one-sentence summary, and a table with the same numbers. Guides: None, Three acts, Five acts, and Your acts (the act breaks the writer marked). No "Fifteen beats".
3. Release both with Threads as **v0.29.0**, "Threads, Color by, and pacing".

What a writer gets: at a glance, whether the script sits indoors or out, by day or by night, and where it talks and where it moves, with the act breaks laid over it.

## 2. Goals

- One menu on the strip that recolors its scene blocks, with a legend in words.
- A pacing chart that reads the script's own pages, with an equivalent table, reachable by keyboard and screen reader.
- Guides the writer chooses, including their own acts.

## 3. Non-goals

- Pacing for novels and Markdown documents (the section is not shown there; the strip is scripts-only already). Stage plays are scripts here: they get pacing and the strip's Scene color and Thread.
- Any guide with named beats at fixed percentages ("Fifteen beats" from the October design): too close to a commercial beat sheet (clean-room rule), and the Phase 2 design had already recorded it as overruled.
- Color by in exports, the Story Atlas, or the Lanes. Thread colors in the strip reuse Threads' colors; nothing new is stored.
- A second "script map" view. The October design's "Show the script map" words become search words on the strip's command (as it decided).

## 4. Anti-goals

- **Viewing changes the file.** Neither Color by nor a guide writes anything into the script (a change from the October design, which wrote `guides` into the metadata block). Both are device settings.
- **Color alone carries meaning.** Every color is named in the legend and in each block's accessible name.
- **Typing gets slower.** The pacing series is computed only while the Stats tab shows Pacing, after typing pauses, as the strip and Stats already do. No long task while typing.
- **Another app's names.** "Color by", "Pacing", and "Guides" are generic; the guides' labels are "Act I", "Act II"… and the writer's own act titles.

## 5. Constraints

- Clean room; nothing new touches the network; both themes; phones; axe on every new surface.
- Chart colors use tokens with a light and dark value each and at least 3:1 against the page (graphics), checked by a unit test, as §8.2 of the October design set out.
- Budgets, by growth (n and 4n, growth under 8): the Color by values for a 120-page script, and `pacingSeries` for a 120-page script.

## 6. Approaches considered

**A. Extend the strip and the Stats tab (chosen).** Color by is a property of the strip's existing blocks (the strip already sizes scenes by length, goes there on a click, outlines the cursor's scene, shows a hover card, and works by keyboard). Pacing is a section in Stats, which already holds per-script charts with tables (Character by scene).

**B. A separate "script map" column and a pacing tab of its own.** More room, but a column takes width from the pane the writer types in, and a new tab duplicates what the strip and Stats already do. Rejected, as in October.

**C. Put pacing into the Lanes.** One picture for everything, but the Lanes answer "where is each thread"; pacing answers "how does the script move" and needs a page axis with a line, not rows of blocks. Rejected.

The maintainer approved A ("Yes" to the recommendation).

## 7. The design

### 7.1 Color by (Structure strip)

- **Where the choice lives** (my call: the strip has no menu button of its own, only each block's right-click menu, and it stays one Tab stop): **Color by** is a submenu (radio group) in every scene block's menu: **Scene color** (default), **Inside or outside**, **Day or night**, **Thread**; a palette command **Color the strip by…** (View) offers the same four; and while Color by isn't Scene color, the legend row starts with a button "Color by: Day or night" that opens the same choice. For a stage play, Inside or outside and Day or night are not offered (a play's scenes are `##` sections with no INT./EXT. heading); if the stored choice is one of them, a play shows Scene color. Remembered on the device: setting `stripColorBy: 'scene' | 'inside' | 'time' | 'thread'`, beside `structureStrip` in `apps/web/app/settings/settings.ts`.
- **Values** (only scene blocks change; section rows stay as they are):
  - Inside or outside: from `insideOf(heading)` in `@drafter/cast`: Inside, Outside, Both, None (no prefix). Four fixed colors.
  - Day or night: from `dayOrNight(text, prefix)`: Day, Night, Other (any other time, or none). Three fixed colors.
  - Thread: each of the scene's threads in its Threads color (`useThreads().info`), the block split into equal horizontal bands, one per thread, in the scene's own label order; a scene with none is the "No thread" tone. The strip holds the threads session only while Color by is Thread and the strip is shown.
- **Legend:** a row under the strip, shown whenever Color by isn't Scene color, naming each value in use as a swatch plus words ("Inside", "Night", "A · The heist"). Hidden from screen readers only if the same words are in every block's name (they are; see next line) — the builder may keep it visible to them instead if that reads better.
- **Accessible names:** each scene block's name gains the value: "Scene 12, INT. WAREHOUSE – NIGHT, 2 pages, inside" / "…, night" / "…, threads A and C".
- **Pure helper** in `@drafter/outline` (or `@drafter/cast` if the dependency direction requires it — builder's call, recorded): `colorValues(index, by): (string[])[]` per scene, the value keys in order; the app maps keys to colors and words.

### 7.2 Pacing (Stats tab)

A **Pacing** section in the Stats tab, after the existing sections, for scripts only; with a link in the tab's section list.

```
 Pacing                                  Guides: [Three acts ▾]
 ▁▃▂▆▃▁▂▅▃▂▁▄▇▂▃▁▂▅▃▂▁▃▂▆   ← each scene's length, along the pages
 ~~~~~~~/‾‾‾\____/‾‾\~~~~   ← share of each page that is dialogue
 ┊ Act I        ┊ Act II              ┊ Act III
 Longest scene: INT. HALL, 4 pages. Most dialogue: pages 30–45.
```

- **Axis:** pages, with the strip's ruler (`rulerMarks`).
- **Bars:** one per scene at its page, its height its length (eighths); click goes to the scene.
- **Line:** `pacingSeries(index, layout)` in `@drafter/outline`: for each page, the share (0–1) of its non-blank printed lines that belong to a speech: the roles `character`, `parenthetical`, `dialogue`, `lyric`, and the engine's `(MORE)`/`(CONT'D)` lines (my call: a cue is part of the speech, so a page of speeches reads 1). Page headers and footers and blank lines don't count. A row of dual dialogue counts once (it is one printed row either way). Smoothed over three pages for the drawing; the raw value per page is in a second table (below).
- **Summary** above the chart: "Longest scene: {heading}, {length}. Most dialogue: pages {a} to {b}." The window is five pages (my call: a stretch a writer would call a sequence; three always reads as three) with the highest mean raw share, ties to the earliest; a script under five pages uses all of it. With no dialogue at all the second sentence is "No dialogue yet." Copy is exact; the mockup's en dash is "to".
- **Guides** (a menu, device setting `pacingGuide: 'none' | 'three' | 'five' | 'yours'`, default `'none'`), drawn as thin dashed lines with a label and page:
  - Three acts: at 25% and 75% of the pages: "Act II", "Act III" (Act I's start is the page's left edge, labeled "Act I").
  - Five acts: at 20%, 40%, 60%, 80%: "Act II" … "Act V".
  - Your acts: at each act the script marks, found as the Story Atlas finds them (`topSections` in `@drafter/story-atlas`, or move it to `@drafter/outline` if the app shouldn't depend on story-atlas — builder's call, recorded), labeled with the act's own title. When the script marks none, the option is shown disabled with "Mark acts with # to see them here."
  - The menu's last line reads "A guide, not a rule."
- **Tables** (the chart's equivalent, keyboard-reachable; the SVG is `aria-hidden`):
  - **By scene:** Scene, Page, Length, Time (the page-rate time the Outline shows; my call, not the dialogue estimate), Dialogue share (the scene's speech lines over its non-blank lines, by the same rule). A row's scene cell is a button that goes there.
  - **Dialogue by page** (my call: the line's own equivalent), inside a disclosure "Dialogue by page" under the first: Page, Dialogue share (raw).
- **States:** "Pacing waits for the pages." until a layout exists; "No scenes yet. Each scene heading you write shows here." with no scenes; read-only states change nothing (pacing only reads).
- **Phone:** the chart fits the width; the table stays below it.

### 7.3 Release

v0.29.0 ships Threads, Color by, and pacing together. The release work (versions, changelog section, What's new, test counts, README, ROADMAP, notes) follows the usual steps and waits for the maintainer's word to tag.

## 8. Left to the builder (decide, and record in DECISIONS)

- Where `colorValues` and the act finder live, given the packages' dependency directions.
- The fixed colors for Inside/Outside/Both/None and Day/Night/Other: from the existing chart and swatch tokens, readable in both themes, at least 3:1 against the strip's background; Night darker than Day in both themes so the pair reads intuitively.
- The bar and line drawing details, the chart's height, and how labels avoid colliding at narrow widths.
- Whether the legend is exposed to screen readers or only visual (see §7.1).
- Test layout: unit tests for `colorValues`, `pacingSeries` (a page of all action is 0; all dialogue 1; a speech across a page break counts on both pages), the guide positions, and the summary; growth tests; e2e for the menu, the remembered choice, the legend, the chart and table, guides including Your acts, keyboard, phone, axe in both themes at both widths.

## 9. Settled after the builder's read (my calls, for the maintainer to check)

1. Color by lives in each block's menu, a palette command, and the legend's own button, not a new strip button (the strip has none and stays one Tab stop).
2. Dialogue share counts every line of a speech, cue included, over non-blank lines; dual dialogue counts a row once.
3. The per-page values get their own table, in a disclosure, so the line has an equivalent.
4. "Time" is the page-rate time.
5. Stage plays don't offer Inside/outside or Day/night; they do get pacing.
6. "Most dialogue" is a five-page window; copy for no dialogue and for short scripts is fixed above.
7. Builder notes: `@drafter/cast` depends on `@drafter/outline`, so `colorValues` lives in cast (or the prefix logic moves); the template roles are `lyric` and `character`.
