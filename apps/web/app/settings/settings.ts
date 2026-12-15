import type { ColorBy } from '@drafter/cast';
import { SPELL_LANGUAGES, type SpellLanguage } from '@drafter/spell';
import type { Paper } from '@drafter/templates';
import { type Ref, readonly, shallowRef } from 'vue';
import { DIFF_COLORS, type DiffColors } from '../compare/colors';
import { db } from '../storage/db';
import { CONTRAST_DEFAULT, isContrast } from './contrast';
import { WRITING_MODES, type WritingMode } from './writing-modes';

export { WRITING_MODES, type WritingMode };

export interface Settings {
  /** Follow the system's light or dark appearance; off by default (Phase 1 design §8). */
  matchSystem: boolean;
  /** Scales both panes evenly: 0.9, 1, 1.15, 1.3, or 1.5. */
  textSize: number;
  /** Drafter's spellcheck in the Source pane, with its own dictionary; on by default (Plan D). The browser's is always off there. */
  spellcheck: boolean;
  /** Strict Fountain (§5.6). */
  strict: boolean;
  /** Source line numbers in the leftmost gutter, so a line can be referred to; off by default (decided 2026-10-26). */
  lineNumbers: boolean;
  /** Typewriter scrolling: the cursor's line stays at the middle of the Source pane; off by default (§7.2). */
  typewriter: boolean;
  /** A short tone when a sprint ends; off by default, so Drafter makes no sound unless asked (§7.3). */
  sprintSound: boolean;
  /** Desktop app only: look on GitHub for a newer version once, when Drafter starts; on by default. */
  checkForUpdates: boolean;
  /** The Source and the Script pane (or the Preview) scroll together; on by default (decided 2026-10-27). */
  scrollSync: boolean;
  /** The element bar over the Source pane, which writes Fountain's marks; on by default (decided 2026-10-27). */
  elementBar: boolean;
  /**
   * The tab and the window say "Drafter", not the script's title: a browser keeps a tab's title
   * in its history and syncs open tabs to its maker's servers (red/blue audit, 2026-11-03). Off
   * by default.
   */
  hideTitle: boolean;
  /** The Source pane's contrast, 40 to 100 (settings/contrast.ts): 90, nearly the highest, by default. */
  sourceContrast: number;
  /** The Script pane's pages' contrast, the same way, on its own. */
  scriptContrast: number;
  /** A typewriter's key clack and carriage bell as you type in the Source (editor/key-sounds.ts); off by default. */
  keySounds: boolean;
  /** Which sound Typewriter sounds makes: Electric, a recorded IBM Selectric II (since 2026-12-15; a buckling-spring keyboard before), by default (decided 2026-12-14), or Manual, the clack and bell. */
  keySound: KeySound;
  /** How big the Cards tab draws its cards, chosen on its slim bar; medium by default (Phase 2 design §7). */
  cardSize: CardSize;
  /** The spellcheck's dictionary: US English by default (Plan D, Call 8). */
  spellLanguage: SpellLanguage;
  /** Check notes and boneyard as well; off by default (Plan D, Call 7). */
  spellNotes: boolean;
  /** My dictionary: words never marked in any script in this browser, kept as typed (technical design §10; Plan D, Call 9). */
  personalDictionary: readonly string[];
  /** The Structure strip above the panes; off by default, to keep the writing screen calm (structure strip design §5). */
  structureStrip: boolean;
  /** The Outline as its tree or as thread lanes (threads design §7.3); the tree by default. */
  outlineView: OutlineView;
  /** What the Structure strip colors its scenes by: each scene's own color by default (color-by and pacing design §7.1). */
  stripColorBy: StripColorBy;
  /** The guide lines on the Stats tab's Pacing chart: none by default (color-by and pacing design §7.1). */
  pacingGuide: PacingGuide;
  /** The lanes as a table, for a screen reader or by choice (threads design §7.3). */
  threadsAsTable: boolean;
  /** The paper of a Markdown document's PDF: US Letter by default (Markdown PDF design §6, Call 20). A script's PDF uses its template's. */
  markdownPaper: Paper;
  /** Colors for changes in Compare's Changes view: red and green, or blue and orange (version-history design §7). */
  diffColors: DiffColors;
  /** Compare's view, the last chosen on its slim bar: the Changes view by default (version-history design §5.1). */
  compareView: CompareView;
  /** The Changes view's layout, the last chosen: unified by default; side by side where the pane is wide enough. */
  diffLayout: DiffLayout;
  /** The Stats tab's Character by scene as a List of text, not the grid: the last chosen, off by default (seeing-the-script design §4.4). */
  gridAsList: boolean;
  /**
   * The pages on screen (the Script tab, Compare's Pages, Show changes): paper on the desk by
   * default, in both themes, or the dark page for writing at night (fresh-look design §4). Never
   * print, the PDF, or an export.
   */
  pageColor: PageColor;
  /**
   * A Markdown document's preview on a sheet of paper, in one of Page colour's whites, or on none:
   * the theme's own page, the default (decided 2026-12-14). On screen only, as Page colour is.
   */
  previewPaper: PreviewPaper;
  /** How the script is typed: Fountain's marks, by default, or Classic Mode's Enter and Tab (Classic Mode design §3.1). One for the app, never in the file. */
  writingMode: WritingMode;
  /** Classic Mode's first-run hint has been dismissed (Classic Mode design §9.3). */
  classicHintSeen: boolean;
}

export type CompareView = 'changes' | 'pages';
export type DiffLayout = 'unified' | 'split';
export type StripColorBy = ColorBy;
export const STRIP_COLOR_BYS: readonly StripColorBy[] = ['scene', 'inside', 'time', 'thread'];
export type PacingGuide = 'none' | 'three' | 'five' | 'yours';
export const PACING_GUIDES: readonly PacingGuide[] = ['none', 'three', 'five', 'yours'];
export type OutlineView = 'tree' | 'lanes';
export const OUTLINE_VIEWS: readonly OutlineView[] = ['tree', 'lanes'];
export const COMPARE_VIEWS: readonly CompareView[] = ['changes', 'pages'];
export const DIFF_LAYOUTS: readonly DiffLayout[] = ['unified', 'split'];

export type KeySound = 'electric' | 'manual';
/** The typewriter sounds, as Settings lists them. */
export const KEY_SOUNDS: readonly KeySound[] = ['electric', 'manual'];

export type PageColor = 'paper' | 'bright' | 'soft' | 'cream' | 'dark';
/** The page colours, as Settings lists them: paper and three more whites, then the dark page. */
export const PAGE_COLORS: readonly PageColor[] = ['paper', 'bright', 'soft', 'cream', 'dark'];

export type PreviewPaper = 'none' | 'paper' | 'bright' | 'soft' | 'cream';
/** What a Markdown document's preview is drawn on: the theme's own page, or a sheet in one of the whites. */
export const PREVIEW_PAPERS: readonly PreviewPaper[] = ['none', 'paper', 'bright', 'soft', 'cream'];

export type CardSize = 'small' | 'medium' | 'large';
/** The card sizes, smallest first. */
export const CARD_SIZES: readonly CardSize[] = ['small', 'medium', 'large'];
/** The papers a Markdown document's PDF can be on, as Settings lists them. */
export const PAPERS: readonly Paper[] = ['letter', 'a4'];

export const DEFAULT_SETTINGS: Settings = {
  matchSystem: false,
  textSize: 1,
  spellcheck: true,
  strict: false,
  lineNumbers: false,
  typewriter: false,
  sprintSound: false,
  checkForUpdates: true,
  scrollSync: true,
  elementBar: true,
  hideTitle: false,
  sourceContrast: CONTRAST_DEFAULT,
  scriptContrast: CONTRAST_DEFAULT,
  keySounds: false,
  keySound: 'electric',
  cardSize: 'medium',
  spellLanguage: 'en-US',
  spellNotes: false,
  personalDictionary: [],
  structureStrip: false,
  outlineView: 'tree',
  stripColorBy: 'scene',
  pacingGuide: 'none',
  threadsAsTable: false,
  markdownPaper: 'letter',
  diffColors: 'red-green',
  compareView: 'changes',
  diffLayout: 'unified',
  gridAsList: false,
  pageColor: 'paper',
  previewPaper: 'none',
  writingMode: 'fountain',
  classicHintSeen: false,
};

/** The text sizes the dialog offers, as multiples of the normal size. */
export const TEXT_SIZES: readonly number[] = [0.9, 1, 1.15, 1.3, 1.5];

/**
 * Whether `key` names a setting. A stored row's key may be anything IndexedDB can hold, and
 * `Object.hasOwn` reads a one-item list as its item: a row keyed `['pageColor']` passed, matched no
 * setting's own check, was held to "a boolean", sorted after the real row, and so set any setting
 * to true or false on every load, whatever Settings then saved (red/blue audit of 14 December
 * 2026, A1). A key is a string.
 */
function isKey(key: unknown): key is keyof Settings {
  return typeof key === 'string' && Object.hasOwn(DEFAULT_SETTINGS, key);
}

/** Whether `value` is one `key` can hold: a stored row from an older or damaged table may not be. */
function isValid(key: keyof Settings, value: unknown): boolean {
  if (key === 'textSize') return typeof value === 'number' && TEXT_SIZES.includes(value);
  if (key === 'sourceContrast' || key === 'scriptContrast') return isContrast(value);
  if (key === 'keySound') return (KEY_SOUNDS as readonly unknown[]).includes(value);
  if (key === 'cardSize') return (CARD_SIZES as readonly unknown[]).includes(value);
  if (key === 'outlineView') return (OUTLINE_VIEWS as readonly unknown[]).includes(value);
  if (key === 'stripColorBy') return (STRIP_COLOR_BYS as readonly unknown[]).includes(value);
  if (key === 'pacingGuide') return (PACING_GUIDES as readonly unknown[]).includes(value);
  if (key === 'markdownPaper') return (PAPERS as readonly unknown[]).includes(value);
  if (key === 'diffColors') return (DIFF_COLORS as readonly unknown[]).includes(value);
  if (key === 'compareView') return (COMPARE_VIEWS as readonly unknown[]).includes(value);
  if (key === 'pageColor') return (PAGE_COLORS as readonly unknown[]).includes(value);
  if (key === 'previewPaper') return (PREVIEW_PAPERS as readonly unknown[]).includes(value);
  if (key === 'writingMode') return (WRITING_MODES as readonly unknown[]).includes(value);
  if (key === 'diffLayout') return (DIFF_LAYOUTS as readonly unknown[]).includes(value);
  if (key === 'spellLanguage') return (SPELL_LANGUAGES as readonly unknown[]).includes(value);
  if (key === 'personalDictionary') {
    // Each entry one word: a non-empty string with no whitespace.
    return Array.isArray(value) && value.every((w) => typeof w === 'string' && /^\S+$/u.test(w));
  }
  return typeof value === 'boolean';
}

export interface SettingsStore {
  settings: Readonly<Ref<Settings>>;
  /** Changes a setting and keeps it in the settings table. An unknown key or a value it can't hold changes nothing. */
  set<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
  /** Settles when the table has been read, whether or not it could be. */
  ready: Promise<void>;
  /** True once the table was read; false before, and for good when it couldn't be. */
  read: Readonly<Ref<boolean>>;
}

/**
 * A set of settings that reads the `settings` table once and keeps every change in it, a row to
 * a setting. The app has one (`useSettings`); a test makes its own to stand for a new visit.
 *
 * Settings are a convenience, not the writer's work: if the table can't be read the defaults
 * stand, and if it can't be written the change holds for this visit and `set` still resolves.
 */
export function createSettings(): SettingsStore {
  const state = shallowRef<Settings>({ ...DEFAULT_SETTINGS });
  /** What `set` has changed, which a slow read must not overwrite. */
  const changed = new Set<keyof Settings>();
  const read = shallowRef(false);

  const ready = (async () => {
    try {
      const rows = await db.settings.toArray();
      const next: Record<string, unknown> = { ...state.value };
      for (const row of rows) {
        // One damaged row doesn't cost the others.
        if (typeof row !== 'object' || row === null) continue;
        const { key, value } = row;
        if (isKey(key) && !changed.has(key) && isValid(key, value)) next[key] = value;
      }
      state.value = next as unknown as Settings;
      read.value = true;
    } catch {
      // The defaults stand, and `read` stays false.
    }
  })();

  async function set<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
    if (!isKey(key) || !isValid(key, value)) return;
    changed.add(key);
    // A list is copied: one read from the settings themselves is a Vue proxy, which IndexedDB
    // (and a worker) can't clone.
    const kept = Array.isArray(value) ? [...value] : value;
    state.value = { ...state.value, [key]: kept };
    try {
      await db.settings.put({ key, value: kept });
    } catch {
      // Held for this visit.
    }
  }

  return { settings: readonly(state), set, ready, read: readonly(read) };
}

let shared: SettingsStore | undefined;

/** The app's settings, read on first use (in the browser). */
export function useSettings(): SettingsStore {
  shared ??= createSettings();
  return shared;
}
