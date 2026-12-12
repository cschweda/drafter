import { redo, undo } from '@codemirror/commands';
import { foldAll, foldable, foldEffect, unfoldAll } from '@codemirror/language';
import { nextDiagnostic, previousDiagnostic } from '@codemirror/lint';
import { openSearchPanel } from '@codemirror/search';
import type { StateCommand } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import {
  canMakeParenthetical,
  type ElementKind,
  elementCommand,
  elementHint,
  forceKind,
  insertMark,
  insertPageBreak,
  isBlankScript,
  MARK_REFUSED,
  structureOf,
  toggleDual,
  withCompletion,
  wrapInBold,
  wrapInBoneyard,
  wrapInItalic,
  wrapInNote,
  wrapInUnderline,
} from '@drafter/cm-fountain';
import { novelStructure } from '@drafter/novel';
import { downTarget, expandOutline, upTarget } from '@drafter/outline';
import { nextTick } from 'vue';
import { MARKDOWN_WHY, useShowChanges } from '~/compare/baseline';
import { useCompare } from '~/compare/use-compare';
import { useFocusMode } from '~/composables/useFocusMode';
import { usePanes } from '~/composables/usePanes';
import { useCuts } from '~/cuts/use-cuts';
import { useDefinitions } from '~/definitions/use-definitions';
import { wordToLookUp } from '~/definitions/word';
import { isDesktopBuild } from '~/desktop';
import { useDrafts } from '~/drafts/use-drafts';
import { useDraftSteps } from '~/drafts/use-steps';
import { applyTextChanges } from '~/editor/apply-changes';
import { sayElement } from '~/editor/element-notice';
import { classicIsOn } from '~/editor/extensions';
import { SAMPLES } from '~/editor/samples';
import { useEditor } from '~/editor/session';
import { DOCUMENT_TYPES } from '~/editor/template';
import { useTemplate } from '~/editor/use-template';
import { setWritingMode } from '~/editor/writing-mode';
import { openSceneHistory } from '~/history/scene-history';
import { MARKDOWN_COMMANDS } from '~/markdown/commands';
import { openNewNote } from '~/notes/use-notes';
import { focusedPassage, focusPassage, passageAt, passageToFocus } from '~/novel/focus';
import { usePassageFocus } from '~/novel/use-focus';
import { useNovel } from '~/novel/use-novel';
import { runMove } from '~/outline/move';
import { sayOutline } from '~/outline/notice';
import { openSceneDetails } from '~/outline/scene-details';
import { useOutline } from '~/outline/use-outline';
import { useProductionActions } from '~/production/use-commands';
import { showScaffold } from '~/scaffold/show';
import { settingsOpen } from '~/settings/dialog';
import { useSettings } from '~/settings/settings';
import { historyOpen } from '~/snapshots/history';
import { useSnapshots } from '~/snapshots/use-snapshots';
import { openCounts } from '~/stats/counts-panel';
import { showStats } from '~/stats/tab';
import { type ExportKind, exportApplies } from '~/storage/export';
import { useGuard } from '~/storage/guard';
import { screenplayFromOutline } from '~/storage/new-script';
import { pickAndOpen, pickAndOpenAs } from '~/storage/open';
import { canRevert, revertToSaved, revertWhy, save, saveAs } from '~/storage/save';
import { useScript } from '~/storage/script';
import { markSpeech, speechAt } from '~/story-atlas/quote-marks';
import { openColorBy } from '~/strip/choose';
import { NOT_FOR_MARKDOWN } from '~/strip/labels';
import { openThreads } from '~/threads/dialogs';
import { showInInspector, type TabId, WIDE_QUERY } from '~/utils/panes';
import { type Behavior, quietly, type When } from './behavior';
import { COMMAND_DATA, commandsFor, MARKDOWN_ACTIONS, modeSwitchApplies } from './data';
import { exportBehaviors } from './export-commands';
import { helpBehaviors } from './help-commands';
import { openPalette, togglePalette } from './palette';
import { type Command, registerCommands } from './registry';
import { removing } from './remove';
import { spellBehaviors } from './spell-commands';
import { sprintBehaviors } from './sprint-commands';

let registered = false;

/**
 * Registers the commands this app has. It runs in the page's setup, where the composables the
 * commands use are available, and once only: a second call (a hot reload) changes nothing.
 */
export function registerBuiltinCommands(): void {
  if (registered) return;
  registered = true;

  const editor = useEditor();
  const { view } = editor;
  const script = useScript();
  const guard = useGuard();
  const panes = usePanes();
  const focus = useFocusMode();
  const colorMode = useColorMode();
  const { settings, set } = useSettings();
  const template = useTemplate();
  const compare = useCompare();
  const comparing = () => compare.current.value !== null;
  const showChanges = useShowChanges();
  const cuts = useCuts();
  const definitions = useDefinitions();
  const drafts = useDrafts();
  const steps = useDraftSteps();
  // Made now, so the focus's start and end are announced from the first one on.
  usePassageFocus();
  /**
   * Next or Previous change: the Compare tab shows (where it isn't), and the change gets focus; with
   * no comparison open, Show changes' marks on the Script pane, which shows.
   */
  const stepChange = (direction: 1 | -1) => () => {
    if (comparing()) {
      compare.show(false);
      compare.step(direction);
      return;
    }
    showTab('script', false);
    showChanges.step(direction);
  };
  const stepsChanges = () => comparing() || (showChanges.on.value && isFountain());

  // ---- When a command applies -------------------------------------------------------------

  const hasScript = () => !!script.project.value;
  const idle = () => hasScript() && !script.busy.value && !guard.taking.value;
  /** Starting a script needs a tab that can edit, and no switch under way. */
  const canStart = () => idle() && !guard.readOnly.value;
  const canEdit = () => !view.state.readOnly;
  /** Fountain's own commands, checks, and scenes mean nothing in a Markdown document. */
  const isFountain = () => editor.kind.value === 'fountain';
  const isMarkdown = () => editor.kind.value === 'markdown';
  const exportsHere = (kind: ExportKind) => exportApplies(kind, editor.kind.value);
  /** When a command applies, for the groups kept in their own modules (help, export). */
  const isNovel = () => isMarkdown() && editor.novel.value;
  const isLocked = () => isFountain() && useProductionActions().read().production !== null;
  const when: When = {
    hasScript,
    idle,
    canStart,
    isFountain,
    isMarkdown,
    isNovel,
    isLocked,
    exportsHere,
  };

  // ---- Showing the editor, and the other tabs ---------------------------------------------

  /**
   * Shows `tab`: on a wide screen the Source is the editor, always on the left, and any other view
   * shows in the Inspector, never in both panes (fresh-look design §3.2, §3.3, Calls 4, 5).
   * `focusPanel` false leaves focus to the caller (Next change puts it on a mark).
   */
  function showTab(tab: TabId, focusPanel = true) {
    // Focus mode shows only the Source: any other tab is for the writer to see.
    if (tab !== 'source') focus.leave();
    if (window.matchMedia(WIDE_QUERY).matches) {
      panes.tabs.value = showInInspector(panes.tabs.value, tab);
    } else {
      panes.phoneTab.value = tab;
    }
    if (!focusPanel) return;
    void nextTick().then(() => {
      if (tab === 'source') view.focus();
      else document.getElementById(`panel-${tab}`)?.focus();
    });
  }

  /** The chapter or section at the cursor of a novel, from the Outline's tree (a frame behind at most). */
  function passageHere(kind: 'chapter' | 'section') {
    if (!isMarkdown() || !editor.novel.value) return null;
    const tree = useNovel().tree.value;
    return tree ? passageAt(tree, view.state.selection.main.head, kind) : null;
  }

  /** Focus on this chapter, or this section: the passage at the cursor shows, and the Source with it. */
  function focusOn(kind: 'chapter' | 'section'): Behavior {
    return {
      enabled: () => !!passageHere(kind),
      why: () =>
        !isMarkdown() || !editor.novel.value
          ? 'Focus is for a novel.'
          : `The cursor isn’t in a ${kind}.`,
      run: () => {
        if (!isMarkdown() || !editor.novel.value) return;
        const tree = novelStructure(view.state.doc.toString());
        const node = passageAt(tree, view.state.selection.main.head, kind);
        if (!node) return;
        focusPassage(view, node.id);
        editor.goto(view.state.selection.main.head);
      },
    };
  }

  /**
   * Runs `act` on the editor, with the Source tab showing and the editor focused first. `goto`
   * does both and keeps the cursor where it is; `act` runs after its focus, so a command that
   * moves focus (the search panel) is not undone by it.
   */
  function onEditor(act: (view: EditorView) => void): () => void {
    return () => {
      editor.goto(view.state.selection.main.head);
      void nextTick().then(() => act(view));
    };
  }

  /** One of the Fountain commands (technical design §3.3): on when the tab can edit a Fountain script. */
  const fountain = (act: (view: EditorView) => unknown): Behavior => ({
    enabled: () => canEdit() && isFountain(),
    run: onEditor((v) => void act(v)),
  });

  /**
   * The element bar's commands (docs/drafter-element-bar-design.md §4), which the bar and the palette
   * both run: the Source shows and has focus, and the command acts on the selection the editor has,
   * which `onEditor` would collapse to the cursor. It opens completion where it begins a heading or a
   * cue. Where an element command would do nothing (the title page, a note, a line that is already
   * dialogue), the bar's notice says why.
   */
  const inEditor = (
    applies: () => boolean,
    act: StateCommand,
    kind?: ElementKind | 'page_break',
  ): Behavior => ({
    enabled: () => canEdit() && applies(),
    run: () => {
      // A blank script in Classic Mode with the editor yet to take focus: the cursor still shares a
      // line with the hidden block, which is no note the writer has ever seen, and focus clears it.
      const blank =
        classicIsOn(view.state) &&
        isBlankScript(view.state, view.state.doc.lineAt(view.state.selection.main.head));
      const hint = kind && !blank && elementHint(kind, view.state);
      if (hint) void sayElement(hint);
      showTab('source');
      void nextTick().then(() => withCompletion(act)(view));
    },
  });
  const element = (kind: ElementKind) => inEditor(isFountain, elementCommand(kind), kind);
  /** What the script's template makes of its structure: a stage play's acts and scenes. */
  const structure = () => structureOf(editor.template.value);
  const isStage = () => !structure().headings;

  /** Setup and Payoff (Phase 2 design §10): a mark at the end of the cursor's line, labels offered. */
  const mark = (head: 'Setup' | 'Payoff'): Behavior => ({
    enabled: () => canEdit() && isFountain(),
    run: () => {
      showTab('source');
      void nextTick().then(() => {
        if (!withCompletion(insertMark(head))(view)) void sayElement(MARK_REFUSED);
      });
    },
  });

  /**
   * Use in Story Atlas and Never use in Story Atlas (story-atlas design §3.1, Call 6): a `[[Quote]]` or
   * `[[No quote]]` mark on the speech holding the cursor, as one undo. Off where the cursor isn't
   * in a speech (or is in dual dialogue, which is never a line on its own).
   */
  const speechHere = () => speechAt(editor.doc.value, view.state.selection.main.head);
  const markLine = (mark: 'quote' | 'no-quote'): Behavior => ({
    enabled: () => canEdit() && isFountain() && speechHere() !== null,
    run: () => {
      const cue = speechHere();
      if (cue === null) return;
      const changes = markSpeech(editor.doc.value, cue, mark);
      if (changes.length > 0 && !applyTextChanges(view, changes)) return;
      void sayElement(
        mark === 'quote'
          ? 'This line will be in the Story Atlas.'
          : 'This line won’t be in the Story Atlas.',
      );
    },
  });

  /** The scene holding the cursor, in the Outline's index. */
  const sceneAtCursor = () => {
    const head = view.state.selection.main.head;
    return useOutline().index.value.scenes.find((s) => head >= s.span.from && head <= s.span.to);
  };
  /** The id Threads… takes for the cursor: its scene's outline id, or its novel passage's node id. */
  const threadsUnit = (): string | null => {
    if (isFountain()) {
      const scene = sceneAtCursor();
      return scene ? useOutline().idOf(scene) : null;
    }
    if (isNovel()) return (passageHere('section') ?? passageHere('chapter'))?.id ?? null;
    return null;
  };
  /** Move scene up or down (Phase 2 design §6.2): the cursor goes with the scene. */
  const moveScene = (direction: 'up' | 'down'): Behavior => ({
    enabled: () => canEdit() && isFountain() && !!sceneAtCursor(),
    run: () => {
      const scene = sceneAtCursor();
      if (!scene) return;
      const index = useOutline().index.value;
      const target =
        direction === 'up' ? upTarget(index, scene.block) : downTarget(index, scene.block);
      runMove(scene.block, target, { keepCursor: true, direction });
      editor.goto(view.state.selection.main.head);
    },
  });

  // ---- What the commands do ---------------------------------------------------------------
  // Each command's id, title, group, and keys are in `data.ts` (the Keyboard shortcuts page reads
  // them without an editor); this is the rest, by id, in the same order.

  const behaviors: Record<string, Behavior> = {
    palette: { run: togglePalette },

    // File
    // One New command for each document type (the chip and the Scripts menu read the same list).
    ...Object.fromEntries(
      DOCUMENT_TYPES.map((type): [string, Behavior] => [
        `new-${type.newKind}`,
        { enabled: canStart, run: quietly(() => script.newScript(type.newKind)) },
      ]),
    ),
    // Switch the Fountain template (the toolbar's chip is hidden below 1024px, so the palette is how a phone does it).
    // Like show/hide line numbers, only the ones that apply are listed: not the current one, and none in a read-only
    // tab or with an unclosed `/*` that the choice would write after. In a Markdown document they are the way back
    // to Fountain (the text is kept). Each runs on the editor, so Mod+Z undoes the block it writes.
    ...Object.fromEntries(
      DOCUMENT_TYPES.filter((type) => type.kind === 'fountain').map((type): [string, Behavior] => [
        `template-${type.id}`,
        {
          // Not the current one: a script that names a template Drafter doesn't have is none of them.
          enabled: () => template.canChooseType(type) && !template.isCurrent(type),
          run: onEditor(() => void template.chooseType(type)),
        },
      ]),
    ),
    // Markdown and Novel are kinds of document, not templates. Markdown is listed in a Fountain script (after
    // asking, because Fountain's formatting stops applying and undo doesn't bring it back) and in a novel (which
    // only drops its template from the comment); Novel in a Fountain script (same question) and in plain Markdown.
    // Neither is listed where it already is.
    ...Object.fromEntries(
      DOCUMENT_TYPES.filter((type) => type.kind === 'markdown').map((type): [string, Behavior] => [
        `document-${type.id}`,
        {
          enabled: () => template.canChooseType(type) && !template.isCurrent(type),
          run: onEditor(() => void template.chooseType(type)),
        },
      ]),
    ),
    open: {
      // A tab that only shows a script says why it can't open one, so this isn't `canStart`.
      enabled: idle,
      run: quietly(pickAndOpen),
    },
    'open-as-screenplay': {
      enabled: idle,
      run: quietly(() => pickAndOpenAs('fountain')),
    },
    // A tab that can't save says so when it's asked to.
    save: { run: quietly(save) },
    'save-as': { run: quietly(saveAs) },
    'revert-to-saved': {
      // Only while there are changes and a saved file to go back to; it says what it did, and undo reverses it.
      enabled: canRevert,
      why: revertWhy,
      run: () => {
        revertToSaved();
        editor.goto(view.state.selection.main.head);
      },
    },
    // History (§11.1): the script's snapshots, opened from here, the app menu, and the status bar's file item.
    // Take snapshot… opens it on its label field (Call 13); a read-only tab's says why it can't take one.
    history: {
      enabled: hasScript,
      run: () => {
        historyOpen.value = { focusLabel: false };
      },
    },
    // Cuts (drafts-and-cuts design §3.2): opens the list, or shows it; shown, it closes. Scripts
    // and Markdown documents alike.
    cuts: {
      enabled: hasScript,
      liveTitle: () => (cuts.shown() ? 'Close Cuts' : 'Cuts…'),
      run: () => {
        if (cuts.shown()) cuts.close(true);
        else cuts.open();
      },
    },
    // Definitions (definitions design §7.5): the word at the cursor (or the selection), in the
    // Definitions tab; with no word there, the tab opens on its search field.
    'look-up-word': {
      run: () => {
        const word = wordToLookUp(view.state);
        definitions.open(word ?? undefined);
      },
    },
    definitions: {
      liveTitle: () => (definitions.showing() ? 'Close Definitions' : 'Definitions…'),
      run: () => {
        if (definitions.showing()) definitions.close(true);
        else definitions.open();
      },
    },
    // Start new draft… (drafts-and-cuts design §2.1): its dialog; for a sample or in a read-only
    // tab it says why. Drafts… opens the list, or shows it; shown, it closes.
    'start-draft': {
      enabled: hasScript,
      run: () => drafts.ask(),
    },
    drafts: {
      enabled: hasScript,
      liveTitle: () => (drafts.shown() ? 'Close Drafts' : 'Drafts…'),
      run: () => {
        if (drafts.shown()) drafts.close(true);
        else drafts.open();
      },
    },
    // Draft by draft… (§2.4): opens the steps, or shows them; shown, they close.
    'draft-steps': {
      enabled: hasScript,
      liveTitle: () => (steps.shown() ? 'Close Draft by draft' : 'Draft by draft…'),
      run: () => {
        if (steps.shown()) steps.close(true);
        else steps.open();
      },
    },
    'take-snapshot': {
      enabled: hasScript,
      run: () => {
        historyOpen.value = { focusLabel: true };
      },
    },
    // The samples (the Scripts menu lists them too).
    ...Object.fromEntries(
      SAMPLES.map((sample): [string, Behavior] => [
        `open-sample-${sample.kind}`,
        { enabled: idle, run: quietly(() => script.openSample(sample.kind)) },
      ]),
    ),
    // Back to the sample's own text, as one change Undo reverses; only while a sample is open and editable. The Help
    // section of the app menu lists it too.
    'reset-sample': {
      enabled: () => script.canResetSample.value,
      run: () => {
        if (script.resetSample()) editor.goto(view.state.selection.main.head);
      },
    },
    // A writer's first document of a kind opens with the sample's text (the bar above it offers this too): the
    // new-document text instead, as one change Undo reverses.
    'start-blank': {
      enabled: () => script.canStartBlank.value,
      run: () => {
        if (script.startBlank()) editor.goto(view.state.selection.main.head);
      },
    },
    // Help: the tour, the help pages, the samples and starters, and the Help menu's dialogs.
    ...helpBehaviors(when),
    // Export: the toolbar's Export menu, the app menu, and the palette run these.
    ...exportBehaviors(when),
    // A Markdown outline as a new screenplay (design §6.5): its headings as sections, its items as stubs.
    'screenplay-from-outline': {
      enabled: () => isMarkdown() && canStart(),
      run: quietly(async () => {
        const text = screenplayFromOutline(view.state.doc.toString(), new Date());
        const made = await script.addScript(text, { kind: 'fountain' });
        await script.open(made.id);
        const stubs = useOutline().index.value.scenes.length;
        void sayOutline(
          `Made a screenplay with ${stubs} scene ${stubs === 1 ? 'stub' : 'stubs'}. Problems lists them.`,
        );
      }),
    },
    remove: {
      enabled: () => idle() && !script.project.value?.sample,
      run: () => {
        removing.value = script.project.value;
      },
    },
    settings: {
      run: () => {
        settingsOpen.value = true;
      },
    },

    // Go
    'go-to-scene': { enabled: isFountain, run: () => openPalette('scene') },
    'go-to-line': { run: () => openPalette('line') },
    // History of this scene (version-history design §6): the scene holding the cursor.
    'scene-history': {
      enabled: () => hasScript() && isFountain() && !!sceneAtCursor(),
      why: () =>
        isMarkdown()
          ? NOT_FOR_MARKDOWN
          : !sceneAtCursor()
            ? 'The cursor isn’t in a scene.'
            : undefined,
      run: () => {
        const scene = sceneAtCursor();
        if (!scene) return;
        openSceneHistory({
          id: useOutline().idOf(scene),
          from: scene.span.from,
          to: scene.span.to,
          heading: scene.heading,
        });
      },
    },
    // Scaffold for this scene (§5.6): the cursor's scene, pinned, so it stays as the cursor moves.
    'scaffold-scene': {
      enabled: () => hasScript() && isFountain() && !!sceneAtCursor(),
      why: () =>
        isMarkdown()
          ? NOT_FOR_MARKDOWN
          : !sceneAtCursor()
            ? 'The cursor isn’t in a scene.'
            : undefined,
      run: () => {
        const scene = sceneAtCursor();
        if (scene) showScaffold({ kind: 'scene', pinned: useOutline().idOf(scene) });
      },
    },
    'next-problem': { enabled: isFountain, run: onEditor((v) => nextDiagnostic(v)) },
    'previous-problem': { enabled: isFountain, run: onEditor((v) => previousDiagnostic(v)) },
    'next-change': { enabled: stepsChanges, run: stepChange(1) },
    'previous-change': { enabled: stepsChanges, run: stepChange(-1) },

    // View
    'show-source': { run: () => showTab('source') },
    'show-script': { enabled: isFountain, run: () => showTab('script') },
    // The Script tab is the Preview in a Markdown document.
    'show-preview': { enabled: isMarkdown, run: () => showTab('script') },
    'show-problems': { run: () => showTab('problems') },
    // A novel has an Outline of its own: its parts, chapters, and sections.
    'show-outline': {
      enabled: () => isFountain() || editor.novel.value,
      run: () => showTab('outline'),
    },
    // The Outline as its Lanes (threads design §7.3), remembered as the switch on its bar is.
    'show-lanes': {
      enabled: () => isFountain() || editor.novel.value,
      why: () => (isMarkdown() && !editor.novel.value ? NOT_FOR_MARKDOWN : undefined),
      run: () => {
        void set('outlineView', 'lanes');
        showTab('outline');
      },
    },
    // Not core tabs (design §5.8): showing one puts it in its pane's slot. Cards and the Outline are a script's or a novel's.
    'show-cards': {
      enabled: () => isFountain() || editor.novel.value,
      run: () => showTab('cards'),
    },
    'show-notes': { enabled: isFountain, run: () => showTab('notes') },
    // Show changes (version-history design §4.1): the Script pane shows, marked or clean.
    'show-changes': {
      enabled: () => hasScript() && isFountain(),
      why: () => (isMarkdown() ? MARKDOWN_WHY : undefined),
      liveTitle: () => (showChanges.on.value ? 'Hide changes' : 'Show changes'),
      run: () => {
        showChanges.toggle();
        if (showChanges.on.value) showTab('script', false);
      },
    },
    // Compare's tab goes with the comparison (Call 16).
    'compare-changes-view': {
      enabled: comparing,
      run: () => {
        compare.setView('changes');
        compare.show();
      },
    },
    // A Markdown document has only the Changes view.
    'compare-pages-view': {
      enabled: () => comparing() && compare.hasPages.value,
      run: () => {
        compare.setView('pages');
        compare.show();
      },
    },
    'close-compare': { enabled: comparing, run: () => compare.close() },
    'focus-mode': {
      // The key is bound on the window, so it leaves focus mode from anywhere, the editor included.
      // Not under a native dialog (the page is the dialog's while it is open), nor while an input method is composing.
      enabled: () => !document.querySelector('dialog[open]') && !view.composing,
      run: focus.toggle,
    },
    // A novel's focus (Novel plan, Task 7), on the passage at the cursor.
    'focus-passage': {
      enabled: () => !!passageHere('chapter'),
      why: () =>
        !isMarkdown() || !editor.novel.value
          ? 'Focus is for a novel.'
          : 'The cursor isn’t in a chapter or a section.',
      run: () => {
        if (!isMarkdown() || !editor.novel.value) return;
        const tree = novelStructure(view.state.doc.toString());
        const node = passageToFocus(
          tree,
          view.state.selection.main.head,
          focusedPassage(view.state),
        );
        if (!node) return;
        focusPassage(view, node.id);
        editor.goto(view.state.selection.main.head);
      },
    },
    'focus-chapter': focusOn('chapter'),
    'focus-section': focusOn('section'),
    'show-whole-book': {
      enabled: () => usePassageFocus().passage.value !== null,
      run: () => {
        usePassageFocus().focus(null);
        editor.goto(view.state.selection.main.head);
      },
    },
    // Sprints (Phase 1 design §7.3): in sprint-commands.ts.
    ...sprintBehaviors(),
    // Production (production design §5): the tab, the lock, the revision sets, Omit scene.
    ...useProductionActions().behaviors,
    // The Stats tab (seeing-the-script design §4.1), beside the Source: the Counts panel's Stats…
    // and the Drafter menu open it too.
    'show-stats': {
      run: () => showStats(),
    },
    // The Counts panel (the status bar's counts item), from the palette: on a phone, which has no
    // status bar (fresh-look Task 6), it is the way to the daily goal.
    'show-counts': {
      run: () => openCounts(),
    },
    // Scaffold (seeing-the-script design §5.6), beside the Source too. A Markdown document has no
    // scenes, so no Scaffold.
    'show-scaffold': {
      enabled: () => hasScript() && isFountain(),
      why: () => (isMarkdown() ? NOT_FOR_MARKDOWN : undefined),
      run: () => showScaffold(),
    },
    // Scaffold's Cast and Places (§5.5), from the palette.
    'scaffold-cast': {
      enabled: () => hasScript() && isFountain(),
      why: () => (isMarkdown() ? NOT_FOR_MARKDOWN : undefined),
      run: () => showScaffold({ kind: 'cast' }),
    },
    'scaffold-places': {
      enabled: () => hasScript() && isFountain(),
      why: () => (isMarkdown() ? NOT_FOR_MARKDOWN : undefined),
      run: () => showScaffold({ kind: 'places' }),
    },
    'switch-theme': {
      run: () => {
        colorMode.preference = colorMode.value === 'light' ? 'dark' : 'light';
      },
    },
    'show-line-numbers': {
      enabled: () => !settings.value.lineNumbers,
      run: () => void set('lineNumbers', true),
    },
    'hide-line-numbers': {
      enabled: () => settings.value.lineNumbers,
      run: () => void set('lineNumbers', false),
    },
    'switch-to-classic': {
      enabled: () => modeSwitchApplies('classic', settings.value.writingMode, editor.kind.value),
      why: () => (isMarkdown() ? NOT_FOR_MARKDOWN : undefined),
      run: () => setWritingMode('classic'),
    },
    'switch-to-fountain': {
      enabled: () => modeSwitchApplies('fountain', settings.value.writingMode, editor.kind.value),
      why: () => (isMarkdown() ? NOT_FOR_MARKDOWN : undefined),
      run: () => setWritingMode('fountain'),
    },
    'switch-writing-mode': {
      enabled: isFountain,
      why: () => (isMarkdown() ? NOT_FOR_MARKDOWN : undefined),
      run: () => setWritingMode(settings.value.writingMode === 'classic' ? 'fountain' : 'classic'),
    },
    'turn-on-typewriter': {
      enabled: () => !settings.value.typewriter,
      run: () => void set('typewriter', true),
    },
    'turn-off-typewriter': {
      enabled: () => settings.value.typewriter,
      run: () => void set('typewriter', false),
    },
    // Typewriter sounds (Settings → Writing): the key and the bell, not the scrolling above.
    'turn-on-key-sounds': {
      enabled: () => !settings.value.keySounds,
      run: () => void set('keySounds', true),
    },
    'turn-off-key-sounds': {
      enabled: () => settings.value.keySounds,
      run: () => void set('keySounds', false),
    },
    // Scroll sync (decided 2026-10-27): the Source bar's Sync scrolling button and Settings set the same row.
    'turn-on-scroll-sync': {
      enabled: () => !settings.value.scrollSync,
      run: () => void set('scrollSync', true),
    },
    'turn-off-scroll-sync': {
      enabled: () => settings.value.scrollSync,
      run: () => void set('scrollSync', false),
    },
    // The element bar (decided 2026-10-27): its ⋯ menu and Settings set the same row.
    'show-element-bar': {
      enabled: () => !settings.value.elementBar,
      run: () => void set('elementBar', true),
    },
    'hide-element-bar': {
      enabled: () => settings.value.elementBar,
      run: () => void set('elementBar', false),
    },
    // The Structure strip (structure strip design §5): the toolbar's Structure button and Settings
    // set the same row. A Fountain script on a wide screen only: a phone never draws it (Call 16).
    'toggle-structure-strip': {
      enabled: () => isFountain() && window.matchMedia(WIDE_QUERY).matches,
      why: () => (isMarkdown() ? NOT_FOR_MARKDOWN : undefined),
      run: () => void set('structureStrip', !settings.value.structureStrip),
    },
    // Color the strip by… (color-by and pacing design §7.1): on while the strip is drawn.
    'strip-color-by': {
      enabled: () =>
        isFountain() && settings.value.structureStrip && window.matchMedia(WIDE_QUERY).matches,
      why: () =>
        isMarkdown()
          ? NOT_FOR_MARKDOWN
          : !window.matchMedia(WIDE_QUERY).matches
            ? 'The structure strip needs a wider window.'
            : 'Turn on the structure strip first.',
      run: () => openColorBy(),
    },
    'fold-all': { run: onEditor((v) => foldAll(v)) },
    'unfold-all': { run: onEditor((v) => unfoldAll(v)) },
    condense: {
      enabled: isFountain,
      run: () => {
        // Every scene folds to its heading and synopsis; the sections stay open, so the Source
        // reads as the outline does.
        const effects = useOutline().index.value.scenes.flatMap((scene) => {
          const line = view.state.doc.lineAt(scene.span.from);
          const range = foldable(view.state, line.from, line.to);
          return range ? [foldEffect.of(range)] : [];
        });
        if (effects.length > 0) view.dispatch({ effects });
        focus.leave();
        if (window.matchMedia(WIDE_QUERY).matches) {
          // The editor on the left, as always, and the Outline in the Inspector.
          panes.tabs.value = showInInspector(panes.tabs.value, 'outline');
        } else {
          panes.phoneTab.value = 'outline';
        }
        void sayOutline(
          'Condensed to the outline: every scene is folded to its heading and synopsis.',
        );
        void nextTick().then(() => document.getElementById('panel-outline')?.focus());
      },
    },
    'expand-all': {
      run: onEditor((v) => {
        unfoldAll(v);
        void sayOutline('Expanded every scene and section.');
      }),
    },

    // Edit
    undo: { enabled: canEdit, run: onEditor((v) => undo(v)) },
    redo: { enabled: canEdit, run: onEditor((v) => redo(v)) },
    find: { run: onEditor((v) => openSearchPanel(v)) },
    // The spellcheck's (Plan D): in spell-commands.ts.
    ...spellBehaviors({ onEditor, showTab }),
    // Expand outline (design §6.5): the selection's outline lines as scene stubs.
    'expand-outline': {
      enabled: () => canEdit() && isFountain(),
      run: () => {
        const { from, to } = view.state.selection.main;
        if (from === to) {
          void sayOutline('Select the outline lines to expand first: = lines and - lists.');
          return;
        }
        const blocked = useOutline().readOnly.value;
        if (blocked) {
          void sayOutline(blocked);
          return;
        }
        const range = { from, to };
        const before = useOutline().index.value.scenes.length;
        const changes = expandOutline(editor.doc.value, editor.template.value, range);
        if (changes.length === 0) {
          void sayOutline('Nothing to expand: no = lines or - lists outside a scene.');
          return;
        }
        useSnapshots().before('before-expand');
        applyTextChanges(view, changes);
        const made = useOutline().index.value.scenes.length - before;
        void sayOutline(
          `Made ${made} scene ${made === 1 ? 'stub' : 'stubs'}. Problems lists them.`,
        );
        editor.goto(view.state.selection.main.head);
      },
    },
    'move-scene-up': moveScene('up'),
    'move-scene-down': moveScene('down'),
    'new-note': {
      enabled: () => isFountain() && useOutline().readOnly.value === null,
      why: () => useOutline().readOnly.value ?? undefined,
      run: () => openNewNote(),
    },
    'scene-details': {
      // On in a read-only tab too: the form opens read-only (Save says why).
      enabled: () => isFountain() && !!sceneAtCursor(),
      run: () => {
        const scene = sceneAtCursor();
        if (scene) openSceneDetails(useOutline().idOf(scene));
      },
    },

    'scene-threads': {
      // On in a read-only tab too: the dialog opens read-only (Save says why).
      enabled: () => !!threadsUnit(),
      why: () => 'The cursor isn’t in a scene or passage.',
      run: () => {
        const id = threadsUnit();
        if (id) openThreads(id);
      },
    },

    // Edit, the element bar's commands
    // On a stage play Scene writes a `##` section and Action is a stage direction (the template's
    // roles), so their titles say so; Act is there only, and Transition only where the template has one.
    'element-scene-heading': {
      ...element('scene_heading'),
      liveTitle: () => (isStage() ? 'Element: Scene (##)' : 'Element: Scene heading'),
    },
    'element-act': inEditor(
      () => isFountain() && structure().actDepth !== null,
      elementCommand('act'),
      'act',
    ),
    'element-action': {
      ...element('action'),
      liveTitle: () => (isStage() ? 'Element: Stage direction' : 'Element: Action'),
    },
    'element-character': element('character'),
    'element-dialogue': element('dialogue'),
    // Off where it doesn't apply, so the palette doesn't offer it (the bar's button says why).
    'element-parenthetical': inEditor(
      () => isFountain() && canMakeParenthetical(view.state),
      elementCommand('parenthetical'),
      'parenthetical',
    ),
    'element-transition': inEditor(
      () => isFountain() && structure().transitions,
      elementCommand('transition'),
      'transition',
    ),
    'element-centered': element('centered'),
    'element-lyric': element('lyric'),
    'element-section': element('section'),
    'element-synopsis': element('synopsis'),
    'element-page-break': inEditor(isFountain, insertPageBreak, 'page_break'),
    'emphasis-bold': inEditor(isFountain, wrapInBold),
    'emphasis-italic': inEditor(isFountain, wrapInItalic),
    'emphasis-underline': inEditor(isFountain, wrapInUnderline),

    // Edit, the Fountain commands (technical design §3.3)
    'make-scene-heading': {
      ...fountain(forceKind('scene_heading')),
      enabled: () => canEdit() && isFountain() && structure().headings,
    },
    'make-action': fountain(forceKind('action')),
    'make-character': fountain(forceKind('character')),
    'make-parenthetical': fountain(forceKind('parenthetical')),
    'make-transition': {
      ...fountain(forceKind('transition')),
      enabled: () => canEdit() && isFountain() && structure().transitions,
    },
    'make-centered': fountain(forceKind('centered')),
    'make-lyric': fountain(forceKind('lyric')),
    'mark-setup': mark('Setup'),
    'mark-payoff': mark('Payoff'),
    'story-atlas-use-line': markLine('quote'),
    'story-atlas-never-line': markLine('no-quote'),
    'dual-dialogue': fountain(toggleDual),
    'wrap-in-note': fountain(wrapInNote),
    'cut-to-boneyard': fountain(wrapInBoneyard),

    // Edit, the element bar's buttons for a Markdown document
    ...Object.fromEntries(
      MARKDOWN_ACTIONS.map(([action]): [string, Behavior] => [
        `markdown-${action}`,
        inEditor(isMarkdown, MARKDOWN_COMMANDS[action]),
      ]),
    ),
  };

  // The data and the behavior must name the same commands: one without the other is a mistake in
  // this file, found the first time the app starts.
  const known = new Set(COMMAND_DATA.map((c) => c.id));
  for (const id of Object.keys(behaviors)) {
    if (!known.has(id)) throw new Error(`The command “${id}” has behavior but no data (data.ts).`);
  }
  // The desktop app leaves out what is only for the web (Download the desktop app).
  registerCommands(
    commandsFor(isDesktopBuild() ? 'desktop' : 'web').map((data): Command => {
      const behavior = behaviors[data.id];
      if (!behavior) throw new Error(`The command “${data.id}” has data but no behavior.`);
      const { liveTitle, ...rest } = behavior;
      const command: Command = { ...data, ...rest };
      // The palette and the desktop menu read the title when they draw, so a getter follows the script.
      if (liveTitle) Object.defineProperty(command, 'title', { get: liveTitle, enumerable: true });
      return command;
    }),
  );
}
