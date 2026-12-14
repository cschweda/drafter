<script setup lang="ts">
import type { Layout } from '@drafter/layout';
import {
  pacingSeries,
  rulerMarks,
  type SceneIndex,
  type Strip,
  sceneDialogueShare,
  smoothed,
} from '@drafter/outline';
import { useLayout } from '~/editor/layout';
import { useEditor } from '~/editor/session';
import { useOutline } from '~/outline/use-outline';
import { type PacingGuide, useSettings } from '~/settings/settings';
import { actStarts, guideLines, pageRows, sceneRows, summaryLine } from '~/stats/pacing-labels';
import { useRates } from '~/stats/timing';

// The Stats tab's Pacing (color-by and pacing design §7.2), for scripts and plays: a bar for each
// scene along the pages, the share of each page that is dialogue as a line, and optional guide
// lines for the acts. The chart is a picture (aria-hidden); its tables are what a screen reader
// and the keyboard get. It only reads: nothing here changes the script.
const { layout } = useLayout();
const outline = useOutline();
const editor = useEditor();
const rates = useRates();
const { settings, set } = useSettings();

// What is drawn is a snapshot: the index and the layout together, taken when a layout that matches
// the script arrives (design §4: after typing pauses, not on every keystroke). While the next
// layout is pending the last snapshot stays, so the chart, the tables, and an opened disclosure
// aren't torn down by every new paragraph. A load is another script: nothing of the last is kept.
interface Snapshot {
  index: SceneIndex;
  layout: Layout;
}
const snapshot = shallowRef<Snapshot | null>(null);
function take() {
  const next = layout.value;
  const current = outline.index.value;
  // A scene without pages means the layout is for another version of the script.
  if (next && current.scenes.every((scene) => scene.pages !== null)) {
    snapshot.value = { index: current, layout: next };
  }
}
watch(layout, take, { immediate: true });
const forgetOnLoad = editor.onChange((changes) => {
  if (changes === null) snapshot.value = null;
});
onBeforeUnmount(forgetOnLoad);

const index = computed(() => snapshot.value?.index ?? null);
const series = computed(() => (snapshot.value ? pacingSeries(snapshot.value.layout) : []));
const pageCount = computed(() => series.value[series.value.length - 1]?.page ?? 0);
const acts = computed(() =>
  snapshot.value ? actStarts(snapshot.value.index, snapshot.value.layout) : [],
);
const hasActs = computed(() => acts.value.length > 0);
/** What is chosen, as shown: a stored Your acts with none marked is shown as None, and draws no lines. */
const guide = computed<PacingGuide>(() => {
  const stored = settings.value.pacingGuide;
  return stored === 'yours' && !hasActs.value ? 'none' : stored;
});
const lines = computed(() => guideLines(guide.value, pageCount.value, acts.value));

const summary = computed(() => summaryLine(index.value?.scenes ?? [], series.value));
const rows = computed(() =>
  snapshot.value
    ? sceneRows(
        snapshot.value.index.scenes,
        sceneDialogueShare(snapshot.value.index, snapshot.value.layout),
        rates.value,
      )
    : [],
);
const perPage = computed(() => pageRows(series.value));

function goTo(at: number) {
  const shown = index.value?.scenes[at];
  if (!shown) return;
  // The same scene in the live script if it is still where it was; else where it was.
  const live = outline.index.value.scenes[at];
  editor.goto((live?.heading === shown.heading ? live : shown).span.from);
}

// The chart is drawn in pixels at the width it has, so its text keeps its size on a phone.
const HEIGHT = 150;
const BARS_BOTTOM = 76;
const LINE_TOP = 84;
const LINE_BOTTOM = 126;
const wrap = ref<HTMLElement>();
const width = shallowRef(640);
let observer: ResizeObserver | undefined;
watch(wrap, (el) => {
  observer?.disconnect();
  if (!el) return;
  observer ??= new ResizeObserver((entries) => {
    const w = entries[0]?.contentRect.width;
    if (w && w > 0) width.value = Math.floor(w);
  });
  observer.observe(el);
});
onBeforeUnmount(() => observer?.disconnect());

const pxPerPage = computed(() => (pageCount.value > 0 ? width.value / pageCount.value : 0));
const linesOnPage = computed(() => {
  const map = new Map<number, number>();
  for (const page of snapshot.value?.layout.pages ?? []) map.set(page.number, page.lines.length);
  return map;
});
const bars = computed(() => {
  const scenes = index.value?.scenes ?? [];
  const most = scenes.reduce((n, s) => Math.max(n, s.pages?.eighths ?? 0), 1);
  const out: Array<{ at: number; x: number; w: number; y: number; h: number }> = [];
  scenes.forEach((scene, at) => {
    const p = scene.pages;
    if (!p) return;
    const into = (p.line - 1) / (linesOnPage.value.get(p.page) || 1);
    const x = (p.page - 1 + into) * pxPerPage.value;
    const w = Math.max(2, (p.eighths / 8) * pxPerPage.value - 1);
    const h = Math.max(2, (p.eighths / most) * (BARS_BOTTOM - 20));
    out.push({ at, x, w: Math.min(w, width.value - x), y: BARS_BOTTOM - h, h });
  });
  return out;
});
const path = computed(() => {
  let d = '';
  let pen = false;
  for (const entry of smoothed(series.value)) {
    if (entry.share === null) {
      pen = false;
      continue;
    }
    const x = (entry.page - 0.5) * pxPerPage.value;
    const y = LINE_BOTTOM - entry.share * (LINE_BOTTOM - LINE_TOP);
    d += `${pen ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    pen = true;
  }
  return d;
});
const marks = computed(() => {
  const strip: Strip = { unit: 'pages', start: 0, length: pageCount.value, rows: [] };
  return rulerMarks(strip, width.value).map((m) => ({ ...m, x: m.at * width.value }));
});
/** Each guide's line and, where it doesn't crowd the one before, its label. */
const guideMarks = computed(() => {
  let lastLabel = Number.NEGATIVE_INFINITY;
  return lines.value.map((g) => {
    const x = (g.page - 1) * pxPerPage.value;
    const showLabel = x - lastLabel >= 96;
    if (showLabel) lastLabel = x;
    return { ...g, x, showLabel, end: x > width.value - 100 };
  });
});

const choices: ReadonlyArray<{ value: PacingGuide; words: string }> = [
  { value: 'none', words: 'None' },
  { value: 'three', words: 'Three acts' },
  { value: 'five', words: 'Five acts' },
  { value: 'yours', words: 'Your acts' },
];

const byScene = ref<HTMLElement>();
const scrollsScenes = useScrollsSideways(byScene);
const byPage = ref<HTMLElement>();
const scrollsPages = useScrollsSideways(byPage);
</script>

<template>
  <section class="section" aria-labelledby="stats-pacing">
    <div class="title-row">
      <h2 id="stats-pacing" tabindex="-1">Pacing</h2>
    </div>
    <p v-if="!index" class="note">Pacing waits for the pages.</p>
    <DEmpty v-else-if="index.scenes.length === 0" icon="i-lucide-clapperboard">No scenes yet. Each scene heading you write shows here.</DEmpty>
    <template v-else>
      <fieldset class="guides">
        <legend>Guides</legend>
        <div v-for="choice in choices" :key="choice.value" class="choice">
          <input
            :id="`pacing-guide-${choice.value}`"
            type="radio"
            name="pacing-guide"
            :value="choice.value"
            :checked="guide === choice.value"
            :disabled="choice.value === 'yours' && !hasActs"
            :aria-describedby="choice.value === 'yours' && !hasActs ? 'pacing-yours-hint' : undefined"
            @change="set('pacingGuide', choice.value)"
          />
          <label :for="`pacing-guide-${choice.value}`">{{ choice.words }}</label>
        </div>
        <p v-if="!hasActs" id="pacing-yours-hint" class="note hint">Mark acts with # to see them here.</p>
        <p class="note hint">A guide, not a rule.</p>
      </fieldset>
      <p class="summary" data-testid="pacing-summary">{{ summary }}</p>
      <div ref="wrap" class="chart">
        <svg
          class="plot"
          :width="width"
          :height="HEIGHT"
          :viewBox="`0 0 ${width} ${HEIGHT}`"
          aria-hidden="true"
          focusable="false"
          data-testid="pacing-chart"
        >
          <g v-for="(g, at) in guideMarks" :key="at" class="guide" data-testid="pacing-guide-line">
            <line :x1="g.x" :x2="g.x" y1="14" :y2="LINE_BOTTOM + 2" />
            <text v-if="g.showLabel" :x="g.end ? g.x - 3 : g.x + 3" y="10" :text-anchor="g.end ? 'end' : 'start'">
              {{ g.label }}, p. {{ g.page }}
            </text>
          </g>
          <rect
            v-for="bar in bars"
            :key="bar.at"
            class="bar"
            :x="bar.x"
            :y="bar.y"
            :width="bar.w"
            :height="bar.h"
            @click="goTo(bar.at)"
          />
          <path class="line" :d="path" />
          <g class="ruler">
            <template v-for="m in marks" :key="m.page">
              <line :x1="m.x" :x2="m.x" :y1="LINE_BOTTOM + 4" :y2="LINE_BOTTOM + (m.numbered ? 9 : 7)" />
              <text v-if="m.numbered" :x="m.x + 2" :y="HEIGHT - 4">{{ m.page }}</text>
            </template>
          </g>
        </svg>
      </div>
      <ul v-if="lines.length > 0" class="sr-only">
        <li v-for="(g, at) in lines" :key="at">{{ g.label }}, page {{ g.page }}</li>
      </ul>

      <div
        ref="byScene"
        class="d-table-scroll"
        :class="{ fits: !scrollsScenes }"
        :role="scrollsScenes ? 'region' : undefined"
        :aria-labelledby="scrollsScenes ? 'stats-pacing' : undefined"
        :tabindex="scrollsScenes ? 0 : undefined"
      >
        <table class="d-table" aria-labelledby="stats-pacing">
          <thead>
            <tr>
              <th scope="col">Scene</th>
              <th scope="col" class="num">Page</th>
              <th scope="col" class="num">Length</th>
              <th scope="col" class="num">Time</th>
              <th scope="col" class="num">Dialogue share</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.at">
              <th scope="row">
                <button type="button" class="link" @click="goTo(row.at)">{{ row.heading }}</button>
              </th>
              <td class="num">{{ row.page }}</td>
              <td class="num">{{ row.length }}</td>
              <td class="num">{{ row.time }}</td>
              <td class="num">{{ row.share }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <details class="by-page">
        <summary>Dialogue by page</summary>
        <div
          ref="byPage"
          class="d-table-scroll"
          :class="{ fits: !scrollsPages }"
          :role="scrollsPages ? 'region' : undefined"
          :aria-label="scrollsPages ? 'Dialogue by page' : undefined"
          :tabindex="scrollsPages ? 0 : undefined"
        >
          <table class="d-table" aria-label="Dialogue by page">
            <thead>
              <tr>
                <th scope="col" class="num">Page</th>
                <th scope="col" class="num">Dialogue share</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in perPage" :key="row.page">
                <th scope="row" class="num">{{ row.page }}</th>
                <td class="num">{{ row.share }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </template>
  </section>
</template>

<style scoped>
.note {
  margin: 6px 0 0;
  color: var(--muted);
}
.guides {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 16px;
  margin: 0 0 8px;
  padding: 0;
  border: 0;
}
.guides legend {
  float: left;
  margin-right: 12px;
  padding: 0;
  font-weight: 600;
}
.choice {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
}
.choice input {
  flex: none;
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--accent-text);
}
.choice label {
  cursor: pointer;
}
.choice input:disabled + label {
  color: var(--muted);
  cursor: default;
}
.choice input:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.hint {
  flex-basis: 100%;
  margin: 0;
}
.summary {
  margin: 4px 0 8px;
}
.chart {
  width: 100%;
  overflow: hidden;
}
.plot {
  display: block;
  font-size: 11px;
}
.bar {
  fill: var(--pace-bar);
  cursor: pointer;
}
.line {
  fill: none;
  stroke: var(--pace-line);
  stroke-width: 2;
  stroke-linejoin: round;
}
.guide line {
  stroke: var(--pace-guide);
  stroke-width: 1;
  stroke-dasharray: 4 3;
}
.guide text,
.ruler text {
  fill: var(--muted);
}
.ruler line {
  stroke: var(--pace-guide);
}
.d-table .link {
  min-height: 24px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--text);
  font: inherit;
  font-weight: inherit;
  text-align: left;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
.d-table .link:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.by-page {
  margin-top: 12px;
}
.by-page summary {
  min-height: 28px;
  font-weight: 600;
  cursor: pointer;
}
.by-page summary:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
@media (forced-colors: active) {
  .bar {
    fill: CanvasText;
  }
  .line {
    stroke: Highlight;
  }
}
</style>
