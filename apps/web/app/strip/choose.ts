import { ref } from 'vue';

/** Whether the Color the strip by… dialog is open: opened by the legend's button and the palette. */
export const colorByOpen = ref(false);

/** Opens the radio choice of what the Structure strip is colored by. */
export function openColorBy(): void {
  colorByOpen.value = true;
}
