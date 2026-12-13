<script setup lang="ts">
import type { LegendEntry } from '~/strip/color-by';

// The Structure strip's legend (color-by and pacing design §7.1): a row under the strip, shown while
// the strip is colored by something other than Scene color. It starts with the button "Color by:
// {choice}", which opens the same choice, then names each color in use as a swatch and its words.
// It stays visible to a screen reader, which reads the same words in each block's name.
defineProps<{ entries: readonly LegendEntry[]; choice: string }>();
defineEmits<{ choose: [] }>();
</script>

<template>
  <div class="legend">
    <button type="button" class="choose" @click="$emit('choose')">Color by: {{ choice }}</button>
    <ul class="entries">
      <li v-for="entry in entries" :key="entry.key" class="entry">
        <span class="swatch" aria-hidden="true" :style="{ background: entry.token }" />{{ entry.words }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.legend {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 14px;
  min-width: 0;
  padding: 0 14px;
  border-top: 1px solid var(--border);
  font-size: 11px;
  line-height: 20px;
}
.choose {
  padding: 0;
  border: 0;
  background: none;
  color: var(--text);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
.choose:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}
.entries {
  display: flex;
  flex-wrap: wrap;
  gap: 0 14px;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}
.entry {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.swatch {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 2px;
}
@media (forced-colors: active) {
  .swatch {
    forced-color-adjust: none;
  }
}
</style>
