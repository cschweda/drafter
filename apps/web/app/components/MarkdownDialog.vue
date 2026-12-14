<script setup lang="ts">
import DDialog from '~/components/ui/DDialog.vue';
import { markdownQuestion } from '~/editor/markdown-question';
import { useEditor } from '~/editor/session';
import { PREVIEW_PAPER_NAMES } from '~/settings/paper-names';
import { PREVIEW_PAPERS, type PreviewPaper, useSettings } from '~/settings/settings';

// Making a Fountain script a Markdown document asks first. Escape is Cancel. Focus starts on
// Cancel, and goes back to what had it (the chip, or the editor after a palette command).
const dialog = ref<InstanceType<typeof DDialog>>();
let answered = false;

// Preview paper, the same setting as in Settings: a choice here is kept at once, whatever the
// answer, and is for every Markdown document (a file has nowhere to keep it).
const { settings, set } = useSettings();
function onPreviewPaper(event: Event) {
  void set('previewPaper', (event.target as HTMLSelectElement).value as PreviewPaper);
}

watch(
  markdownQuestion,
  async (question) => {
    if (!question) return;
    answered = false;
    await nextTick();
    if (dialog.value && !dialog.value.open) dialog.value.showModal();
  },
  { flush: 'post' },
);

// The question is about the script that was open: another one opening (a key works under the
// dialog) answers it No. `chooseType` also checks, for a switch that keeps the editor's text.
const { loaded } = useEditor();
watch(loaded, () => {
  if (markdownQuestion.value) choose(false);
});

function choose(ok: boolean) {
  answered = true;
  dialog.value?.close();
  markdownQuestion.value?.answer(ok);
}

// Escape closes the dialog without a button.
function onClose() {
  // A close that comes after another question opened the dialog again is the old one's.
  if (dialog.value?.open) return;
  if (!answered) markdownQuestion.value?.answer(false);
}
</script>

<template>
  <DDialog size="sm"
    ref="dialog"
    class="confirm"
    aria-labelledby="markdown-title"
    aria-describedby="markdown-why"
    @close="onClose"
  >
    <template v-if="markdownQuestion">
      <h2 id="markdown-title" class="d-dialog-title">Make this a Markdown document?</h2>
      <p id="markdown-why">
        The text stays as it is, but Fountain’s formatting, keys, and checks stop applying, and
        the pages give way to a preview. Undo won’t reverse this. Choose Screenplay or Stage play
        in the template menu to switch back; the text is kept.
      </p>
      <div class="paper">
        <label for="markdown-preview-paper">Preview paper</label>
        <select
          id="markdown-preview-paper"
          aria-describedby="markdown-preview-paper-why"
          :value="settings.previewPaper"
          @change="onPreviewPaper"
        >
          <option v-for="paper in PREVIEW_PAPERS" :key="paper" :value="paper">
            {{ PREVIEW_PAPER_NAMES[paper] }}
          </option>
        </select>
        <p id="markdown-preview-paper-why" class="paper-why">
          Draw the preview on a sheet of paper, or on none. It’s for every Markdown document, and
          Settings has it too.
        </p>
      </div>
      <div class="d-dialog-footer">
        <DButton autofocus @click="choose(false)">Cancel</DButton>
        <DButton variant="primary" danger @click="choose(true)">Make it Markdown</DButton>
      </div>
    </template>
  </DDialog>
</template>

<style scoped>
p {
  margin: 0;
}
.paper {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 6px 12px;
  margin-top: 14px;
}
.paper label {
  font-weight: 600;
}
.paper select {
  justify-self: start;
  min-height: 30px;
  padding: 0 6px;
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  background: var(--surface);
  color: var(--text);
  font: inherit;
}
.paper-why {
  grid-column: 1 / -1;
  color: var(--muted);
  font-size: 13px;
}
</style>
