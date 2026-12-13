// What each built-in command IS: its id, title, group, and keys. What it DOES (`run`, `enabled`) is
// in `builtin.ts`, which needs the editor and the session. The Keyboard shortcuts page is
// prerendered and has no editor, so it reads this list (Phase 1 design §5.4), and the palette, the
// menus, and that page can't disagree. Script modules' commands are added at run time and are not
// here. This file imports only plain data, by relative paths, so a test outside the app can read it.

import { SUPPORT_ON, SUPPORT_PAGE } from '../about/support';
import { SAMPLES } from '../editor/sample-kinds';
import { STARTER_KINDS } from '../editor/starter-kinds';
import { DOCUMENT_TYPES } from '../editor/template';
import type { DocumentKind } from '../markdown/kind';
import type { WritingMode } from '../settings/writing-modes';
import { SPRINT_MINUTES } from '../stats/sprint-minutes';
import type { CommandGroup } from './registry';

export interface CommandData {
  id: string;
  title: string;
  group: CommandGroup;
  /** An `i-lucide-*` name the palette draws instead of its group's icon. */
  icon?: string;
  /** In CodeMirror's notation, such as `Mod-k` or `Mod-Alt-1`. */
  keys?: string;
  /** The registry binds `keys` on the whole page (see `Command.global`). */
  global?: boolean;
  /** More words the palette's search finds it by, beside its title (Call 39). */
  keywords?: readonly string[];
  /** Only on the web: the desktop app doesn't register it. */
  webOnly?: boolean;
}

/** What a writer looking for Production might search the palette for. */
const PRODUCTION_WORDS = ['production', 'lock', 'revisions', 'scene numbers', 'shooting script'];

/** What someone who wants to leave a tip might search the palette for (the page never says "donate"). */
const SUPPORT_WORDS = ['tip', 'tip jar', 'donate', 'sponsor', 'thanks', 'ko-fi', 'support'];

/** What a writer who wants Classic Mode might search the palette for. */
const MODE_WORDS = ['final draft', 'mode', 'typing'];

/** Whether Switch to Classic Mode or Switch to Fountain Mode would do something: a Fountain script, in the other mode. */
export const modeSwitchApplies = (
  target: WritingMode,
  current: WritingMode,
  kind: DocumentKind,
): boolean => kind === 'fountain' && target !== current;

/**
 * Where a help page sits in the help pages' bar (layouts/docs.vue): one dropdown each, in this
 * order, so the bar is four items wide rather than every page in a row.
 */
export const HELP_SECTIONS = [
  { id: 'writing', title: 'Writing' },
  { id: 'files', title: 'Files' },
  { id: 'about', title: 'About' },
] as const;
export type HelpSection = (typeof HELP_SECTIONS)[number]['id'];

export interface HelpPage {
  id: string;
  /** The route, prerendered, and the service worker's entry. */
  path: string;
  title: string;
  /** Its dropdown in the help pages' bar. */
  section: HelpSection;
}

/** The help pages (Phase 1 design §4.5): prerendered at `path`, and opened from Help and the palette. */
export const HELP_PAGES: readonly HelpPage[] = [
  {
    id: 'help-what-is',
    path: '/docs/what-is-drafter',
    title: 'What is Drafter?',
    section: 'about',
  },
  { id: 'help-why', path: '/docs/why', title: 'Why Drafter', section: 'about' },
  // Only in a build that has the maintainer's Ko-fi page (about/support.ts).
  ...(SUPPORT_ON ? [SUPPORT_PAGE] : []),
  {
    id: 'help-fountain',
    path: '/docs/fountain',
    title: 'Fountain cheat sheet',
    section: 'writing',
  },
  {
    id: 'help-classic-mode',
    path: '/docs/classic-mode',
    title: 'Classic Mode',
    section: 'writing',
  },
  { id: 'help-novel', path: '/docs/novel', title: 'Novel', section: 'writing' },
  { id: 'help-production', path: '/docs/production', title: 'Production', section: 'writing' },
  { id: 'help-threads', path: '/docs/threads', title: 'Threads', section: 'writing' },
  { id: 'help-saving', path: '/docs/saving', title: 'Saving and your browser', section: 'files' },
  {
    id: 'help-drafts-and-cuts',
    path: '/docs/drafts-and-cuts',
    title: 'Drafts and cuts',
    section: 'writing',
  },
  { id: 'help-story-atlas', path: '/docs/story-atlas', title: 'Story Atlas', section: 'writing' },
  {
    id: 'help-drafter-for-claude',
    path: '/docs/drafter-for-claude',
    title: 'Drafter for Claude',
    section: 'files',
  },
  { id: 'help-self-hosting', path: '/docs/self-hosting', title: 'Self-hosting', section: 'files' },
  {
    id: 'help-shortcuts',
    path: '/docs/shortcuts',
    title: 'Keyboard shortcuts',
    section: 'writing',
  },
  { id: 'help-privacy', path: '/docs/privacy', title: 'Privacy', section: 'about' },
  { id: 'help-open-formats', path: '/docs/open-formats', title: 'Open formats', section: 'files' },
  { id: 'help-licences', path: '/docs/licences', title: 'Third-party licences', section: 'about' },
  { id: 'help-technical', path: '/docs/technical', title: 'Technical details', section: 'about' },
  { id: 'help-whats-new', path: '/docs/whats-new', title: 'What’s new', section: 'about' },
];

/** The Download page: a help page, but not listed with them; Help's entry for it is web-only. */
export const DOWNLOAD_PAGE: Omit<HelpPage, 'section'> = {
  id: 'download-desktop',
  path: '/docs/download',
  title: 'Download Drafter',
};

/** The address a link uses: the page's directory, which is where a static host serves it (no redirect). */
export const helpHref = (page: Pick<HelpPage, 'path'>): string => `${page.path}/`;

/** What the palette and the shortcuts page call the command that opens a help page. */
export const helpCommandTitle = (page: Pick<HelpPage, 'title'>): string =>
  `Open the page: ${page.title}`;

const fountain = (id: string, title: string, keys?: string): CommandData => ({
  id,
  title,
  group: 'Edit',
  ...(keys && { keys }),
});

const element = (id: string, name: string, keys?: string): CommandData => ({
  id: `element-${id}`,
  title: `Element: ${name}`,
  group: 'Edit',
  ...(keys && { keys }),
});

/** The Markdown buttons' actions (`markdown/commands.ts`), and what the palette calls each. */
export const MARKDOWN_ACTIONS = [
  ['heading', 'Heading'],
  ['bold', 'Bold'],
  ['italic', 'Italic'],
  ['list', 'List'],
  ['numbered', 'Numbered list'],
  ['quote', 'Quote'],
  ['link', 'Link'],
  ['code', 'Code'],
] as const;

/** Every built-in command, in the order the palette lists them. */
export const COMMAND_DATA: readonly CommandData[] = [
  { id: 'palette', title: 'Go to scene or command', group: 'Go', keys: 'Mod-k', global: true },

  // File
  // One New command for each document type, in `DOCUMENT_TYPES` order.
  ...DOCUMENT_TYPES.map(
    (type): CommandData => ({
      id: `new-${type.newKind}`,
      title: type.newTitle,
      group: 'File',
      ...(type.newKeys && { keys: type.newKeys, global: true }),
    }),
  ),
  // The guided starters (out-the-door design §1.5): a first screenplay and stage play that teach
  // themselves, after the New items. No key: they are used once or twice.
  ...STARTER_KINDS.map(
    (starter): CommandData => ({ id: starter.command, title: starter.title, group: 'File' }),
  ),
  // The Fountain templates, then Markdown as a kind of document.
  ...DOCUMENT_TYPES.filter((type) => type.kind === 'fountain').map(
    (type): CommandData => ({
      id: `template-${type.id}`,
      title: `Template: ${type.name}`,
      group: 'File',
    }),
  ),
  ...DOCUMENT_TYPES.filter((type) => type.kind === 'markdown').map(
    (type): CommandData => ({
      id: `document-${type.id}`,
      title: `Document: ${type.name}`,
      group: 'File',
    }),
  ),
  { id: 'open', title: 'Open…', group: 'File', keys: 'Mod-o', global: true },
  // Open's picker, but a .md or .markdown comes in as a new screenplay (Call 23).
  { id: 'open-as-screenplay', title: 'Open as screenplay…', group: 'File' },
  { id: 'save', title: 'Save', group: 'File', keys: 'Mod-s', global: true },
  { id: 'save-as', title: 'Save As…', group: 'File', keys: 'Mod-Shift-s', global: true },
  { id: 'revert-to-saved', title: 'Revert to Saved', group: 'File' },
  { id: 'history', title: 'History…', group: 'File', icon: 'i-lucide-history' },
  // Cuts (drafts-and-cuts design §3.2, §6, Call 16): a tab, opened and closed from here. It
  // replaced Deleted scenes, whose name it keeps as a keyword; the maintainer looks for it as
  // "show all versions".
  {
    id: 'cuts',
    title: 'Cuts…',
    group: 'File',
    icon: 'i-lucide-scissors',
    keywords: [
      'deleted scenes',
      'show all versions',
      'versions',
      'deleted',
      'cut scenes',
      'cuts',
      'put back',
    ],
  },
  { id: 'take-snapshot', title: 'Take snapshot…', group: 'File', icon: 'i-lucide-camera' },
  // Definitions (definitions design §7.5): the 1913 Webster's, in a tab that exists only while open.
  // Look up word takes the selection or the word at the cursor; Shift-F7 is Word's Thesaurus key,
  // and global, so it works from the Definitions tab too (and Firefox's Style Editor gives way).
  {
    id: 'look-up-word',
    title: 'Look up word',
    group: 'Edit',
    icon: 'i-lucide-book-a',
    keys: 'Shift-F7',
    global: true,
    keywords: ['define', 'definition', 'dictionary', 'meaning', 'webster', 'w1913'],
  },
  {
    id: 'definitions',
    title: 'Definitions…',
    group: 'View',
    icon: 'i-lucide-book-a',
    keywords: ['define', 'dictionary', 'webster', 'w1913', 'look up'],
  },
  // Drafts (drafts-and-cuts design §2, §6): the writer's word is Draft, and the palette finds them
  // by "version" too (§2.5, Call 26). No default key (as v0.18.0).
  {
    id: 'start-draft',
    title: 'Start new draft…',
    group: 'File',
    icon: 'i-lucide-milestone',
    keywords: ['new version', 'version', 'freeze', 'milestone'],
  },
  {
    id: 'drafts',
    title: 'Drafts…',
    group: 'File',
    icon: 'i-lucide-milestone',
    keywords: ['versions', 'version', 'open draft by ID', 'draft history'],
  },
  // Draft by draft (drafts-and-cuts design §2.4, §6): the steps from one draft to the next.
  {
    id: 'draft-steps',
    title: 'Draft by draft…',
    group: 'File',
    icon: 'i-lucide-git-commit-vertical',
    keywords: ['versions', 'version', 'how it changed', 'what changed', 'timeline', 'drafts'],
  },
  ...SAMPLES.map(
    (sample): CommandData => ({
      id: `open-sample-${sample.kind}`,
      title: `Open sample: ${sample.name}`,
      group: 'File',
    }),
  ),
  { id: 'reset-sample', title: 'Reset sample', group: 'File' },
  { id: 'start-blank', title: 'Start blank', group: 'File' },
  { id: 'take-the-tour', title: 'Take the tour', group: 'Help' },
  ...HELP_PAGES.map(
    (page): CommandData => ({
      id: page.id,
      title: helpCommandTitle(page),
      group: 'Help',
      ...(page.id === SUPPORT_PAGE.id && { keywords: SUPPORT_WORDS }),
    }),
  ),
  { id: DOWNLOAD_PAGE.id, title: 'Download the desktop app', group: 'Help', webOnly: true },
  // Help → Sample scripts: a tiny sample of each kind, opened as a new script of the writer's own.
  ...SAMPLES.map(
    (sample): CommandData => ({
      id: `sample-script-${sample.kind}`,
      title: `Sample script: ${sample.name}`,
      group: 'Help',
    }),
  ),
  // Report a problem and Suggest an idea: a dialog that fills in GitHub's new-issue page (or an
  // email), which the writer submits there themselves. Drafter never sends anything.
  {
    id: 'report-problem',
    title: 'Report a problem…',
    group: 'Help',
    icon: 'i-lucide-bug',
    keywords: ['bug', 'bug report', 'submit', 'issue', 'feedback', 'github', 'contact', 'email'],
  },
  {
    id: 'suggest-idea',
    title: 'Suggest an idea…',
    group: 'Help',
    icon: 'i-lucide-lightbulb',
    keywords: [
      'feature',
      'request',
      'feature request',
      'idea',
      'feedback',
      'github',
      'contact',
      'email',
    ],
  },
  // The version, system, browser, screen, and settings, for a GitHub issue (`about/setup.ts`).
  {
    id: 'copy-technical-details',
    title: 'Copy technical details',
    group: 'Help',
    icon: 'i-lucide-clipboard-copy',
    keywords: ['bug report', 'version', 'system', 'browser', 'setup', 'issue', 'github'],
  },
  { id: 'check-for-updates', title: 'Check for updates…', group: 'Help' },
  { id: 'about-drafter', title: 'About Drafter', group: 'Help', icon: 'i-lucide-info' },
  { id: 'export-pdf', title: 'Export as PDF', group: 'File' },
  { id: 'export-md', title: 'Export as Markdown file', group: 'File' },
  { id: 'export-html', title: 'Export as HTML', group: 'File' },
  {
    id: 'export-epub',
    title: 'Export as EPUB',
    group: 'File',
    keywords: ['e-book', 'ebook', 'e-reader', 'tablet'],
  },
  // A picture of the script for a non-writer (story-atlas design §1.1): its dialog, then one page.
  {
    id: 'export-story-atlas',
    title: 'Export as Story Atlas…',
    group: 'File',
    icon: 'i-lucide-map',
    keywords: ['visual', 'teaser', 'share', "what I'm writing"],
  },
  // A copy of the script's own text; the script stays on its file, as it doesn't after Save As.
  {
    id: 'export-fountain',
    title: 'Export as Fountain (.fountain)',
    group: 'File',
    keywords: ['copy', 'duplicate', 'fountain file', 'save a copy'],
  },
  { id: 'export-txt', title: 'Export as plain text', group: 'File' },
  { id: 'export-fdx', title: 'Export as Final Draft (.fdx)', group: 'File' },
  { id: 'export-treatment', title: 'Export as treatment…', group: 'File' },
  // A novel's standard manuscript, to send to an agent or a publisher, after its dialog (manuscript
  // design, "Where it sits in the app"): as a PDF, and as a Word file, which most ask for.
  {
    id: 'export-manuscript-pdf',
    title: 'Export as Manuscript (PDF)…',
    group: 'File',
    keywords: ['submission', 'agent', 'standard manuscript format', 'docx', 'Word'],
  },
  {
    id: 'export-manuscript-docx',
    title: 'Export as Manuscript (Word)…',
    group: 'File',
    keywords: ['submission', 'agent', 'standard manuscript format', 'docx', 'Word'],
  },
  // A locked script's revised pages (production design §8), after its dialog.
  {
    id: 'export-revised-pages',
    title: 'Export as Revised pages (PDF)…',
    group: 'File',
    keywords: [...PRODUCTION_WORDS, 'revised pages', 'colored pages', 'Blue pages', 'Pink pages'],
  },
  // One actor's sides (production design §10), after its dialog.
  {
    id: 'export-sides',
    title: 'Export as Sides (PDF)…',
    group: 'File',
    keywords: [...PRODUCTION_WORDS, 'sides', 'actor', 'audition', 'character pages', 'call sheet'],
  },
  // The breakdown report (production design §9): a row per scene, with no dialog.
  {
    id: 'export-breakdown-csv',
    title: 'Export as Breakdown (CSV)',
    group: 'File',
    keywords: [...PRODUCTION_WORDS, 'breakdown', 'scene list', 'spreadsheet', 'cast per scene'],
  },
  {
    id: 'export-breakdown-pdf',
    title: 'Export as Breakdown (PDF)',
    group: 'File',
    keywords: [...PRODUCTION_WORDS, 'breakdown', 'scene list', 'cast per scene'],
  },
  { id: 'export-options', title: 'Export options…', group: 'File' },
  { id: 'screenplay-from-outline', title: 'New screenplay from this outline', group: 'File' },
  { id: 'remove', title: 'Remove from this browser', group: 'File' },
  { id: 'settings', title: 'Settings…', group: 'File', keys: 'Mod-,', global: true },

  // Go
  { id: 'go-to-scene', title: 'Go to scene…', group: 'Go' },
  { id: 'go-to-line', title: 'Go to line…', group: 'Go' },
  // History of this scene (version-history design §6, §8): the scene holding the cursor.
  {
    id: 'scene-history',
    title: 'History of this scene…',
    group: 'Go',
    icon: 'i-lucide-history',
    keywords: ['versions of this scene', 'scene versions'],
  },
  // Scaffold for this scene (§5.6): the cursor's scene, pinned.
  { id: 'scaffold-scene', title: 'Scaffold for this scene', group: 'Go', icon: 'i-lucide-users' },
  { id: 'next-problem', title: 'Next problem', group: 'Go', keys: 'F8' },
  { id: 'previous-problem', title: 'Previous problem', group: 'Go', keys: 'Shift-F8' },
  // The spellcheck's (Plan D, Call 11): F7, the usual key, turns on caret browsing in Firefox.
  { id: 'next-misspelling', title: 'Next misspelling', group: 'Go', keys: 'Mod-;' },
  { id: 'previous-misspelling', title: 'Previous misspelling', group: 'Go', keys: 'Mod-Shift-;' },

  // View
  // The editor, always on the left on a wide screen (fresh-look design §3.2): "Write" finds it too.
  { id: 'show-source', title: 'Show Source', group: 'View', keywords: ['write', 'editor'] },
  { id: 'show-script', title: 'Show Script', group: 'View' },
  { id: 'show-preview', title: 'Show Preview', group: 'View' },
  { id: 'show-problems', title: 'Show Problems', group: 'View' },
  { id: 'show-outline', title: 'Show Outline', group: 'View' },
  // The Outline's Lanes (threads design §7.3): a row per plot thread along the work.
  { id: 'show-lanes', title: 'Show Lanes', group: 'View', keywords: ['threads', 'storylines'] },
  { id: 'show-cards', title: 'Show Cards', group: 'View' },
  { id: 'show-notes', title: 'Show Notes', group: 'View' },
  // Compare's (Phase 2 design §11.2, Call 21): N and Shift+N in the Compare tab, which is not a
  // registry key; from anywhere else these, while a comparison is open. They sit in View with
  // Close comparison, the desktop menu's home for Compare.
  // Show changes on the Script pane (version-history design §4.1): its title says Hide changes
  // while it is on. Next change and Previous change go through its marks with no comparison open.
  { id: 'show-changes', title: 'Show changes', group: 'View', icon: 'i-lucide-diff' },
  { id: 'next-change', title: 'Next change', group: 'View' },
  { id: 'previous-change', title: 'Previous change', group: 'View' },
  // Compare's two views (version-history design §5.1, §8), while a comparison is open.
  { id: 'compare-changes-view', title: 'Compare’s Changes view', group: 'View' },
  { id: 'compare-pages-view', title: 'Compare’s Pages view', group: 'View' },
  { id: 'close-compare', title: 'Close comparison', group: 'View' },
  {
    id: 'focus-mode',
    title: 'Toggle focus mode',
    group: 'View',
    icon: 'i-lucide-scan',
    keys: 'Mod-Shift-Enter',
    global: true,
  },
  // A novel's focus (Novel plan, Task 7): one chapter or one section shows, the rest of the book is
  // hidden (never removed). Mod+Alt+F for the passage at the cursor, Mod+Alt+Shift+F for all of it.
  // Focus on this passage: the section at the cursor, or its chapter; again, the section's chapter.
  {
    id: 'focus-passage',
    title: 'Focus on this passage',
    group: 'View',
    keys: 'Mod-Alt-f',
    global: true,
    keywords: ['novel', 'chapter', 'section', 'hide the rest'],
  },
  {
    id: 'focus-chapter',
    title: 'Focus on this chapter',
    group: 'View',
    keywords: ['novel', 'passage', 'one chapter', 'hide the rest'],
  },
  {
    id: 'focus-section',
    title: 'Focus on this section',
    group: 'View',
    keywords: ['novel', 'passage', 'one section', 'hide the rest'],
  },
  {
    id: 'show-whole-book',
    title: 'Show the whole book',
    group: 'View',
    keys: 'Mod-Alt-Shift-f',
    global: true,
    keywords: ['novel', 'unfocus', 'everything'],
  },
  ...SPRINT_MINUTES.map(
    (minutes): CommandData => ({
      id: `sprint-${minutes}`,
      title: `Start a ${minutes}-minute sprint`,
      group: 'View',
    }),
  ),
  { id: 'sprint-pause', title: 'Pause sprint', group: 'View' },
  { id: 'sprint-resume', title: 'Resume sprint', group: 'View' },
  { id: 'sprint-stop', title: 'Stop sprint', group: 'View' },
  { id: 'sprint-hide', title: 'Hide sprint countdown', group: 'View' },
  { id: 'sprint-show', title: 'Show sprint countdown', group: 'View' },
  {
    id: 'show-counts',
    title: 'Counts and daily goal…',
    group: 'View',
    keywords: ['word count', 'page count', 'goal', 'sprint'],
  },
  { id: 'show-stats', title: 'Show stats', group: 'View' },
  // Scaffold (seeing-the-script design §5.6): a tab beside the Source showing who is in the
  // cursor's scene. No key of its own; the palette finds it by these words too.
  {
    id: 'show-scaffold',
    title: 'Show Scaffold',
    group: 'View',
    icon: 'i-lucide-users',
    keywords: ['cast', 'characters', 'who is in this scene', 'locations'],
  },
  // Scaffold's lists (§5.5, §9): every character, and every place, each a link to its page.
  {
    id: 'scaffold-cast',
    title: 'Show the cast',
    group: 'View',
    icon: 'i-lucide-users',
    keywords: ['characters', 'Scaffold'],
  },
  {
    id: 'scaffold-places',
    title: 'Show the places',
    group: 'View',
    icon: 'i-lucide-map-pin',
    keywords: ['locations', 'Scaffold'],
  },
  // Production (production design §5): the tab with the lock, the revision sets, and the scene numbers.
  {
    id: 'show-production',
    title: 'Show Production',
    group: 'View',
    icon: 'i-lucide-clapperboard',
    keywords: PRODUCTION_WORDS,
  },
  { id: 'switch-theme', title: 'Switch theme', group: 'View' },
  { id: 'show-line-numbers', title: 'Show line numbers', group: 'View' },
  { id: 'hide-line-numbers', title: 'Hide line numbers', group: 'View' },
  { id: 'turn-on-typewriter', title: 'Turn on typewriter scrolling', group: 'View' },
  { id: 'turn-off-typewriter', title: 'Turn off typewriter scrolling', group: 'View' },
  // The sounds, apart from the scrolling, by name: a key clack and a carriage bell (key-sounds.ts).
  {
    id: 'turn-on-key-sounds',
    title: 'Turn on typewriter sounds',
    group: 'View',
    keywords: ['sound', 'click', 'bell', 'audio', 'clack'],
  },
  {
    id: 'turn-off-key-sounds',
    title: 'Turn off typewriter sounds',
    group: 'View',
    keywords: ['sound', 'click', 'bell', 'audio', 'mute', 'silent'],
  },
  { id: 'turn-on-scroll-sync', title: 'Turn on scroll sync', group: 'View' },
  { id: 'turn-off-scroll-sync', title: 'Turn off scroll sync', group: 'View' },
  {
    id: 'switch-to-classic',
    title: 'Switch to Classic Mode',
    group: 'View',
    keywords: MODE_WORDS,
  },
  {
    id: 'switch-to-fountain',
    title: 'Switch to Fountain Mode',
    group: 'View',
    keywords: MODE_WORDS,
  },
  {
    id: 'switch-writing-mode',
    title: 'Switch writing mode',
    group: 'View',
    keys: 'Mod-Alt-0',
    global: true,
    keywords: MODE_WORDS,
  },
  { id: 'show-element-bar', title: 'Show the element bar', group: 'View' },
  { id: 'hide-element-bar', title: 'Hide the element bar', group: 'View' },
  // The Structure strip (structure strip design §5, Call 31): Mod+Alt+O, read from the physical
  // key with Alt held (`matchesKey`), so Option's character on a Mac doesn't matter.
  {
    id: 'toggle-structure-strip',
    title: 'Toggle the structure strip',
    group: 'View',
    icon: 'i-lucide-panel-top',
    keys: 'Mod-Alt-o',
    global: true,
  },
  // Color by (color-by and pacing design §7.1): what the strip's scenes are colored by.
  {
    id: 'strip-color-by',
    title: 'Color the strip by…',
    group: 'View',
    icon: 'i-lucide-palette',
    keywords: ['map', 'script map'],
  },
  { id: 'fold-all', title: 'Fold all', group: 'View', keys: 'Ctrl-Alt-[' },
  { id: 'unfold-all', title: 'Unfold all', group: 'View', keys: 'Ctrl-Alt-]' },
  // Condense and expand (Phase 2 design §6.4): the names a writer looks for, for folding.
  { id: 'condense', title: 'Condense to outline', group: 'View' },
  { id: 'expand-all', title: 'Expand all', group: 'View' },

  // Edit
  { id: 'undo', title: 'Undo', group: 'Edit', keys: 'Mod-z' },
  // The Outline's moves, for the scene holding the cursor (Phase 2 design §6.2).
  { id: 'move-scene-up', title: 'Move scene up', group: 'Edit' },
  { id: 'move-scene-down', title: 'Move scene down', group: 'Edit' },
  // Scene details (Phase 2 design §9), for the scene holding the cursor.
  { id: 'scene-details', title: 'Scene details…', group: 'Edit' },
  // Threads… (Threads design §7.4), for the scene or passage holding the cursor.
  { id: 'scene-threads', title: 'Threads…', group: 'Edit' },
  // New note (Phase 2 design §8): at the end of the cursor's line, with an optional category.
  { id: 'new-note', title: 'New note…', group: 'Edit' },
  { id: 'expand-outline', title: 'Expand outline', group: 'Edit' },
  // Production (production design §5, §6.4, §7), for a script: Clear marks and Unlock ask first.
  {
    id: 'production-lock',
    title: 'Lock pages and scene numbers',
    group: 'Edit',
    icon: 'i-lucide-lock',
    keywords: PRODUCTION_WORDS,
  },
  {
    id: 'production-next-set',
    title: 'Start the next revision',
    group: 'Edit',
    keywords: [...PRODUCTION_WORDS, 'revision set', 'colored pages', 'Blue pages', 'Pink pages'],
  },
  {
    id: 'production-write-numbers',
    title: 'Write new scene numbers',
    group: 'Edit',
    keywords: [...PRODUCTION_WORDS, 'A-scenes', 'A-numbers'],
  },
  {
    id: 'production-omit-scene',
    title: 'Omit scene',
    group: 'Edit',
    keywords: [...PRODUCTION_WORDS, 'OMITTED', 'cut scene'],
  },
  {
    id: 'production-clear-marks',
    title: 'Clear marks…',
    group: 'Edit',
    keywords: PRODUCTION_WORDS,
  },
  {
    id: 'production-unlock',
    title: 'Unlock…',
    group: 'Edit',
    icon: 'i-lucide-lock-open',
    keywords: PRODUCTION_WORDS,
  },

  { id: 'redo', title: 'Redo', group: 'Edit', keys: 'Mod-Shift-z' },
  { id: 'find', title: 'Find', group: 'Edit', keys: 'Mod-f' },
  // Check spelling shows Problems on its Spelling group (Plan D, Call 13).
  { id: 'check-spelling', title: 'Check spelling', group: 'Edit' },
  // The spelling menu's (Plan D): the last three act on the misspelled word at the cursor.
  { id: 'spelling-suggestions', title: 'Spelling suggestions', group: 'Edit', keys: 'Mod-.' },
  {
    id: 'add-to-script-dictionary',
    title: 'Add word to this script’s dictionary',
    group: 'Edit',
  },
  { id: 'add-to-my-dictionary', title: 'Add word to my dictionary', group: 'Edit' },
  { id: 'ignore-misspelling', title: 'Ignore misspelling here', group: 'Edit' },

  // Edit, the element bar's commands (docs/drafter-element-bar-design.md §4): natural Fountain,
  // with a forcing mark only where a line needs one, on Mod-Alt-1…7 (decided 2026-10-27). Dual
  // dialogue, the note, and the boneyard are the commands below.
  element('scene-heading', 'Scene heading', 'Mod-Alt-1'),
  // A stage play's act, a `#` section (the template's act heading).
  element('act', 'Act'),
  element('action', 'Action', 'Mod-Alt-2'),
  element('character', 'Character', 'Mod-Alt-3'),
  element('dialogue', 'Dialogue'),
  element('parenthetical', 'Parenthetical', 'Mod-Alt-4'),
  element('transition', 'Transition', 'Mod-Alt-5'),
  element('centered', 'Centered text', 'Mod-Alt-6'),
  element('lyric', 'Lyric', 'Mod-Alt-7'),
  element('section', 'Section'),
  element('synopsis', 'Synopsis'),
  element('page-break', 'Page break'),
  { id: 'emphasis-bold', title: 'Emphasis: Bold', group: 'Edit' },
  { id: 'emphasis-italic', title: 'Emphasis: Italic', group: 'Edit' },
  { id: 'emphasis-underline', title: 'Emphasis: Underline', group: 'Edit' },

  // Edit, the Fountain commands (technical design §3.3). Each forces a kind with its mark, whatever
  // the line reads as without one, and has no key: the keys are the element commands' above.
  fountain('make-scene-heading', 'Force scene heading (.)'),
  fountain('make-action', 'Force action (!)'),
  fountain('make-character', 'Force character (@)'),
  fountain('make-parenthetical', 'Force parenthetical ( )'),
  fountain('make-transition', 'Force transition (>)'),
  fountain('make-centered', 'Force centered text (> <)'),
  fountain('make-lyric', 'Force lyric (~)'),
  fountain('dual-dialogue', 'Dual dialogue', 'Mod-Shift-d'),
  fountain('wrap-in-note', 'Wrap in a note', 'Mod-/'),
  fountain('mark-setup', 'Mark a setup'),
  fountain('mark-payoff', 'Mark a payoff'),
  // The Story Atlas's lines of dialogue (story-atlas design §3.1, Call 6): the speech at the cursor.
  fountain('story-atlas-use-line', 'Use in Story Atlas'),
  fountain('story-atlas-never-line', 'Never use in Story Atlas'),
  fountain('cut-to-boneyard', 'Cut to the boneyard', 'Mod-Shift-/'),

  // Edit, the element bar's buttons for a Markdown document (the design, §5)
  ...MARKDOWN_ACTIONS.map(
    ([action, name]): CommandData => ({
      id: `markdown-${action}`,
      title: `Markdown: ${name}`,
      group: 'Edit',
    }),
  ),
];

/** The commands the app registers: all of them on the web, and all but the web-only ones in the desktop app. */
export const commandsFor = (app: 'web' | 'desktop'): readonly CommandData[] =>
  app === 'desktop' ? COMMAND_DATA.filter((c) => !c.webOnly) : COMMAND_DATA;
