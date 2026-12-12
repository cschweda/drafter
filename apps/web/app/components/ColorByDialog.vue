<script setup lang="ts">
import DDialog from '~/components/ui/DDialog.vue';
import { useEditor } from '~/editor/session';
import { useSettings } from '~/settings/settings';
import { colorByOpen } from '~/strip/choose';
import { choicesFor, effectiveColorBy } from '~/strip/color-by';

// Color the strip by… (color-by and pacing design §7.1): the same four choices as the block menu's
// Color by, as radio buttons. A choice is made at once and remembered on this device; nothing is
// written to the script. A stage play is offered Scene color and Thread only.

const editor = useEditor();
const { settings, set } = useSettings();
const dialog = ref<InstanceType<typeof DDialog>>();
const isPlay = computed(() => editor.template.value.id === 'stage-play-standard');
const choices = computed(() => choicesFor(isPlay.value));
const by = computed(() => effectiveColorBy(settings.value.stripColorBy, isPlay.value));

watch(colorByOpen, async (now) => {
  await nextTick();
  const el = dialog.value;
  if (!el) return;
  if (now && !el.open) el.showModal();
  else if (!now && el.open) el.close();
});

function onClose() {
  colorByOpen.value = false;
}
</script>

<template>
  <DDialog size="sm" ref="dialog" aria-labelledby="color-by-title" @close="onClose">
    <h2 id="color-by-title" class="d-dialog-title">Color the strip by…</h2>
    <fieldset>
      <legend class="sr-only">Color by</legend>
      <div v-for="choice in choices" :key="choice.value" class="choice">
        <input
          :id="`color-by-${choice.value}`"
          type="radio"
          name="color-by"
          :value="choice.value"
          :checked="by === choice.value"
          @change="set('stripColorBy', choice.value)"
        />
        <label :for="`color-by-${choice.value}`">{{ choice.words }}</label>
      </div>
    </fieldset>
    <div class="d-dialog-footer">
      <DButton variant="primary" @click="dialog?.close()">Close</DButton>
    </div>
  </DDialog>
</template>

<style scoped>
fieldset {
  margin: 0 0 12px;
  padding: 0;
  border: 0;
}
.choice {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
}
.choice input {
  flex: none;
  width: 16px;
  height: 16px;
  margin: 0;
}
</style>
