import { completionKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, invertedEffects, redo } from '@codemirror/commands';
import { foldGutter, foldKeymap } from '@codemirror/language';
import { lintKeymap, previousDiagnostic } from '@codemirror/lint';
import { search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
  ViewPlugin,
} from '@codemirror/view';
import {
  COMPOSITION_CHECK_MS,
  type CursorElement,
  classic,
  fountain,
  invertSceneMoves,
  invertSpellMarks,
  metadataKept,
  parsedDoc,
  relint as relintView,
  sceneIds,
  spellMarks,
} from '@drafter/cm-fountain';
import type { Template } from '@drafter/templates';
import { commandById } from '../commands/registry';
import type { DocumentKind } from '../markdown/kind';
import type { WritingMode } from '../settings/settings';
import { useSettings } from '../settings/settings';
import { onSpellContextMenu } from '../spell/menu';
import { sayClassic } from './element-notice';
import { keepCursorOnFocus } from './keep-cursor';
import { keySounds } from './key-sounds';
import { provisionalNumbersExtension } from './provisional';
import { revealedLine } from './reveal-line';
import { theme } from './theme';
import { typewriterScrolling } from './typewriter';

/**
 * Drafter's spellcheck in the Source pane (Plan D): the spelling marks (`spellMarks()`, which
 * `useSpell` fills from its worker) when the setting is on, nothing when it is off. The browser's
 * own spellcheck is off there either way (Call 18): its underlines would be a second, different
 * opinion on the same words. The page turns the browser's off everywhere else too (nuxt.config.ts).
 */
export const spellcheck = new Compartment();

const NOTHING: Extension = [];

const SPELL_MARKS = spellMarks();
const BROWSER_SPELLCHECK_OFF = EditorView.contentAttributes.of({ spellcheck: 'false' });

/**
 * `spellcheck.reconfigure(spellcheckExtension(on))` switches it. The same extension comes back
 * for the same answer, so `applyEditorSettings` can tell that nothing changed.
 */
export function spellcheckExtension(on: boolean): Extension {
  return on ? SPELL_MARKS : NOTHING;
}

/**
 * The line numbers, which Plan 4's setting turns on with `lineNumbers()`. It starts empty, and it
 * comes before every other gutter, so the numbers sit at the far left of the source.
 */
export const lineNumbersGutter = new Compartment();

/**
 * Typewriter scrolling (`typewriter.ts`), which the setting turns on. It starts empty;
 * `typewriter.reconfigure(typewriterExtension(on))` switches it.
 */
export const typewriter = new Compartment();

/**
 * Made once, so that changing another setting reconfigures the compartment with the plugin it
 * already holds: rebuilding it would take the room above and below the text away for a moment,
 * and a long script's scroll position with it.
 */
const TYPEWRITER = typewriterScrolling();

export function typewriterExtension(on: boolean): Extension {
  return on ? TYPEWRITER : NOTHING;
}

/**
 * Read-only, for a script that another tab is editing. `readOnlyExtension(true)` stops the keymap's
 * commands and the text's `contenteditable`, so nothing can be typed, pasted, or dropped in.
 */
export const readOnly = new Compartment();

export function readOnlyExtension(on: boolean): Extension {
  return [EditorState.readOnly.of(on), EditorView.editable.of(!on)];
}

/**
 * What the Source pane knows about the kind of document: `fountain()` for a screenplay or a stage
 * play, `markdownMode()` for a Markdown one. In Markdown, Fountain's keys, completion, folding,
 * highlighting, and lint are all off, because they are all in `fountain()`.
 */
export const language = new Compartment();

/**
 * Classic Mode (`classic()`, Classic Mode design §3.4) or nothing. It sits ahead of `language`, so
 * that Classic's keys run first, and with it empty none of Classic's code is in the editor.
 */
export const writingMode = new Compartment();

/**
 * Made once, as `TYPEWRITER` is, so changing another setting doesn't rebuild it. What it says comes
 * in the middle of a view update, so it's queued: a say that reached a listener which dispatched
 * would throw there.
 */
const CLASSIC = classic({ say: (text) => queueMicrotask(() => void sayClassic(text)) });

/** What `writingMode` holds in Fountain Mode, and always in a Markdown document. */
export const CLASSIC_OFF = NOTHING;

/** The same object each time. Markdown gets nothing, whatever the setting. */
export function writingModeExtension(mode: WritingMode, kind: DocumentKind): Extension {
  return mode === 'classic' && kind === 'fountain' ? CLASSIC : NOTHING;
}

/** Whether Classic Mode is in this editor state. */
export const classicIsOn = (state: EditorState): boolean => writingMode.get(state) === CLASSIC;

let active: EditorView | undefined;

/**
 * Remembers the view the extensions are in, for `relint`. The one editor lives for the visit, and
 * `setState` (a project opened) makes this plugin again on the same view, so it never lets go.
 */
const remember = ViewPlugin.define((view) => {
  active = view;
  return {};
});

/**
 * Lints again now, through cm-fountain's `relint` (a bare `forceLinting` doesn't re-run its
 * source). `fountain()` reads the template and the lint options on each run, so the settings and a
 * template change call this to have the new ones read.
 */
export function relint(): void {
  const view = active;
  if (!view) return;
  // Not in the middle of an input method's composition: the lint's dispatch would redraw the text
  // being composed, and drop what the editor hasn't read yet. A whole replacement (select all,
  // then the new text) is one composition that first empties the document, which changes the
  // template the text names (a stage play's goes back to the default), and that calls this
  // (Task 9, c). It lints a task after the composition ends, once the editor has read it.
  if (composing(view)) {
    if (waiting) return;
    waiting = true;
    // The composition's end, or the editor losing focus, lints again. A composition can also be
    // abandoned with neither (an input method switched off mid-word), so a check every so often
    // finds it over too: the relint never stays stuck waiting.
    const dom = view.contentDOM;
    const done = () => {
      dom.removeEventListener('compositionend', done);
      dom.removeEventListener('blur', done);
      clearInterval(check);
      setTimeout(() => {
        waiting = false;
        relint();
      });
    };
    const check = setInterval(() => {
      if (!composing(view) || active !== view) done();
    }, COMPOSITION_CHECK_MS);
    dom.addEventListener('compositionend', done, { once: true });
    dom.addEventListener('blur', done, { once: true });
    return;
  }
  relintView(view);
}
const composing = (view: EditorView) => view.composing || view.compositionStarted;
/** A relint waits for a composition to end. */
let waiting = false;

/** How often a waiting relint checks that the composition is still going: Classic Mode's wait's too. */
export { COMPOSITION_CHECK_MS };

const LINE_NUMBERS = lineNumbers();

/** `lineNumbersGutter.reconfigure(lineNumbersExtension(on))` shows or hides the numbers. */
export function lineNumbersExtension(on: boolean): Extension {
  return on ? LINE_NUMBERS : NOTHING;
}

export interface EditorHooks {
  template: () => Template;
  /** Read at each lint; the Strict Fountain setting is in it. */
  lintOptions?: () => { strict?: boolean };
  onCursorElement: (element: CursorElement | null) => void;
  /** Told why an element key (Mod-Alt-1…7) did nothing, for the element bar's notice. */
  onHint?: (message: string) => void;
}

let markdownModule: typeof import('../markdown/editor') | undefined;

/**
 * Loads Markdown's editor mode (a Lezer grammar and the HTML, CSS, and JavaScript grammars it
 * nests) the first time a document needs it: a Fountain-only visitor never downloads it. Until it
 * has arrived, a Markdown document's language is empty (plain text), and the session
 * reconfigures the language when this resolves.
 */
export function loadMarkdownMode(): Promise<void> {
  return import('../markdown/editor').then((module) => {
    markdownModule = module;
  });
}

export const markdownModeLoaded = (): boolean => markdownModule !== undefined;

/** The language extension for a kind of document: `language.reconfigure(languageExtension(…))` switches it. */
export function languageExtension(
  { template, lintOptions, onCursorElement, onHint }: EditorHooks,
  kind: DocumentKind,
): Extension {
  if (kind === 'markdown') return markdownModule ? markdownModule.markdownMode() : [];
  // Drafter's settings block is hidden and kept in Fountain too, as in Classic Mode.
  return [fountain({ template, lintOptions, onCursorElement, onHint }), metadataKept];
}

/**
 * Everything the one editor is made of, around `fountain()` (technical design §3) or, for a
 * Markdown document, `markdownMode()`. The parse of the text as Fountain (`parsedDoc`) is kept in
 * both: the session and the layout read it, and it is cheap, so a switch of kind is one
 * reconfigure of the language and nothing else.
 */
/** Undo and redo carry a moved scene's id back and forth (Phase 2 design §5.2). */
export const sceneMoveHistory: Extension = invertedEffects.of(invertSceneMoves);

/** Undo puts back the marks Add to this script's dictionary took off, and redo takes them off again. */
export const spellMarkHistory: Extension = invertedEffects.of(invertSpellMarks);

/**
 * A key that runs a registered command (the spelling keys: Plan D, Call 11), when it's on. A key
 * whose command is off (spellcheck is off) is left to the browser.
 */
const commandKey = (key: string, id: string) => ({
  key,
  run: () => {
    const command = commandById(id);
    if (!command || (command.enabled && !command.enabled())) return false;
    void command.run();
    return true;
  },
});

export function editorExtensions(hooks: EditorHooks, kind: DocumentKind = 'fountain'): Extension {
  return [
    remember,
    lineNumbersGutter.of(lineNumbersExtension(false)),
    typewriter.of(typewriterExtension(false)),
    parsedDoc,
    // Each scene's and section's identity for the visit (Phase 2 design §5.2), after the parse it reads.
    sceneIds,
    sceneMoveHistory,
    spellMarkHistory,
    writingMode.of(NOTHING),
    language.of(languageExtension(hooks, kind)),
    history(),
    drawSelection(),
    // The current line, which carries the bar that shows the editor has focus (editor/theme.ts).
    highlightActiveLine(),
    revealedLine,
    // A locked screenplay's new scenes show their A-numbers, dimmed (production/provisional.ts).
    provisionalNumbersExtension,
    foldGutter(),
    search(),
    EditorView.lineWrapping,
    // A dropped file is the page's to open (`DropZone.vue`), not CodeMirror's to paste in: its own
    // drop handler reads a file's text into the script at the pointer. Returning true stops that
    // handler (and its default), and the event goes on to the window. Dragged text still drops in.
    // A right-click on a marked word opens the spelling menu, not the browser's; anywhere else the
    // browser's (or the desktop app's) menu is untouched (Call 12).
    EditorView.domEventHandlers({
      drop: (event) => Array.from(event.dataTransfer?.types ?? []).includes('Files'),
      contextmenu: (event, view) => onSpellContextMenu(event, view),
    }),
    // Focus that comes back to a busy page leaves the cursor where it was (editor/keep-cursor.ts).
    keepCursorOnFocus,
    // Settings → Typewriter sounds, off by default, and which sound: read at each key, so the
    // settings need no reconfigure, and aren't read until a key is pressed.
    keySounds(() => {
      const { keySounds: on, keySound } = useSettings().settings.value;
      return on ? keySound : null;
    }),
    // Save, Save As, Open, and New are the page's: the command registry binds their keys on the
    // window, before the editor sees them. These commands' keys are the editor's own.
    keymap.of([
      { key: 'Shift-F8', run: previousDiagnostic },
      { key: 'Mod-Shift-z', run: redo, preventDefault: true },
      commandKey('Mod-.', 'spelling-suggestions'),
      commandKey('Mod-;', 'next-misspelling'),
      commandKey('Mod-Shift-;', 'previous-misspelling'),
    ]),
    // Below fountain()'s own keys, which sit at Prec.high.
    keymap.of([
      ...searchKeymap,
      ...historyKeymap,
      ...foldKeymap,
      ...lintKeymap,
      ...completionKeymap,
      ...defaultKeymap,
    ]),
    // The explicit tabindex is for axe, which doesn't count a contenteditable as focusable
    // content of the scroller (`scrollable-region-focusable`); the text is a tab stop anyway.
    EditorView.contentAttributes.of({ 'aria-label': 'Source', tabindex: '0' }),
    BROWSER_SPELLCHECK_OFF,
    spellcheck.of(spellcheckExtension(true)),
    readOnly.of(readOnlyExtension(false)),
    theme,
  ];
}
