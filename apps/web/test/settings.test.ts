import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  createSettings,
  DEFAULT_SETTINGS,
  PAGE_COLORS,
  PAPERS,
  TEXT_SIZES,
  WRITING_MODES,
} from '../app/settings/settings';
import { db } from '../app/storage/db';

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
});

describe('settings', () => {
  test('starts from the defaults', async () => {
    const store = createSettings();
    expect(store.settings.value).toEqual(DEFAULT_SETTINGS);
    await store.ready;
    expect(store.settings.value).toEqual({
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
      sourceContrast: 90,
      scriptContrast: 90,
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
    });
  });

  test.each([
    ['outlineView', 'tree', 'lanes', ['list', 'Lanes', true, null]],
    ['stripColorBy', 'scene', 'thread', ['x', 'Thread', true, null]],
    ['pacingGuide', 'none', 'five', ['x', 'Five', true, null]],
    ['diffColors', 'red-green', 'blue-orange', ['blue', 'red', true, null]],
    ['compareView', 'changes', 'pages', ['lines', 'Pages', 1, null]],
    ['diffLayout', 'unified', 'split', ['side-by-side', 'Split', false, null]],
    ['pageColor', 'paper', 'dark', ['light', 'Dark', true, null]],
    ['writingMode', 'fountain', 'classic', ['final-draft', 'Classic', true, null]],
  ] as const)(
    '%s is %s by default, and a stored %s is kept, and anything else isn’t',
    async (key, byDefault, other, wrong) => {
      const first = createSettings();
      await first.ready;
      expect(first.settings.value[key]).toBe(byDefault);
      await first.set(key, other as never);
      expect(await db.settings.get(key)).toEqual({ key, value: other });
      const second = createSettings();
      await second.ready;
      expect(second.settings.value[key]).toBe(other);
      await second.set(key, wrong[0] as never);
      expect(second.settings.value[key]).toBe(other);
      for (const value of wrong) {
        await db.settings.clear();
        await db.settings.put({ key, value });
        const store = createSettings();
        await store.ready;
        expect(store.settings.value[key], String(value)).toBe(byDefault);
      }
    },
  );

  test('writingMode starts as fountain, and a bad row is refused', async () => {
    expect(WRITING_MODES).toEqual(['fountain', 'classic']);
    await db.settings.clear();
    await db.settings.put({ key: 'writingMode', value: 'screenplay' });
    const store = createSettings();
    await store.ready;
    expect(store.settings.value.writingMode).toBe('fountain');
    expect(store.settings.value.classicHintSeen).toBe(false);
  });

  test('paper for Markdown PDFs is US Letter by default, and a stored a4 is kept, and anything else isn’t', async () => {
    expect(PAPERS).toEqual(['letter', 'a4']);
    const first = createSettings();
    await first.ready;
    expect(first.settings.value.markdownPaper).toBe('letter');
    await first.set('markdownPaper', 'a4');
    expect(await db.settings.get('markdownPaper')).toEqual({ key: 'markdownPaper', value: 'a4' });
    const second = createSettings();
    await second.ready;
    expect(second.settings.value.markdownPaper).toBe('a4');
    // A paper Drafter doesn't have changes nothing, set or stored.
    await second.set('markdownPaper', 'legal' as never);
    expect(second.settings.value.markdownPaper).toBe('a4');
    for (const value of ['legal', 'A4', true, null]) {
      await db.settings.clear();
      await db.settings.put({ key: 'markdownPaper', value });
      const store = createSettings();
      await store.ready;
      expect(store.settings.value.markdownPaper, String(value)).toBe('letter');
    }
  });

  test('settings saved before Page colour existed load, with the pages on paper', async () => {
    // An older visit's rows: no pageColor among them (fresh-look design §4).
    await db.settings.bulkPut([
      { key: 'textSize', value: 1.15 },
      { key: 'diffColors', value: 'blue-orange' },
      { key: 'lineNumbers', value: true },
    ]);
    const store = createSettings();
    await store.ready;
    expect(store.read.value).toBe(true);
    expect(store.settings.value).toEqual({
      ...DEFAULT_SETTINGS,
      textSize: 1.15,
      diffColors: 'blue-orange',
      lineNumbers: true,
    });
    expect(store.settings.value.pageColor).toBe('paper');
    expect(PAGE_COLORS).toEqual(['paper', 'bright', 'soft', 'cream', 'dark']);
  });

  test('the structure strip is off by default, and a stored true is kept', async () => {
    const first = createSettings();
    await first.ready;
    expect(first.settings.value.structureStrip).toBe(false);
    await first.set('structureStrip', true);
    expect(await db.settings.get('structureStrip')).toEqual({
      key: 'structureStrip',
      value: true,
    });
    const second = createSettings();
    await second.ready;
    expect(second.settings.value.structureStrip).toBe(true);
    // A value it can't hold changes nothing.
    await second.set('structureStrip', 'yes' as never);
    expect(second.settings.value.structureStrip).toBe(true);
  });

  test('keeps the language, the notes setting, and My dictionary', async () => {
    const first = createSettings();
    await first.ready;
    await first.set('spellLanguage', 'en-GB');
    await first.set('spellNotes', true);
    await first.set('personalDictionary', ['Zephyrine', 'Ormsby']);
    expect(await db.settings.get('personalDictionary')).toEqual({
      key: 'personalDictionary',
      value: ['Zephyrine', 'Ormsby'],
    });
    const second = createSettings();
    await second.ready;
    expect(second.settings.value).toMatchObject({
      spellLanguage: 'en-GB',
      spellNotes: true,
      personalDictionary: ['Zephyrine', 'Ormsby'],
    });
    // A language Drafter doesn't have changes nothing.
    await second.set('spellLanguage', 'fr-FR' as never);
    expect(second.settings.value.spellLanguage).toBe('en-GB');
  });

  test('ignores a damaged personal dictionary', async () => {
    for (const value of [
      'Zephyrine',
      ['Zephyrine', 4],
      ['Zephyrine', ''],
      ['two words'],
      [' Zephyrine'],
      { 0: 'Zephyrine' },
      null,
    ]) {
      await db.settings.clear();
      await db.settings.bulkPut([
        { key: 'personalDictionary', value },
        { key: 'spellLanguage', value: 'en-AU' },
        { key: 'spellNotes', value: 'yes' },
      ]);
      const store = createSettings();
      await store.ready;
      expect(store.settings.value, JSON.stringify(value)).toEqual(DEFAULT_SETTINGS);
      await store.set('personalDictionary', value as never);
      expect(store.settings.value.personalDictionary).toEqual([]);
    }
  });

  test('cardSize defaults to medium', async () => {
    const store = createSettings();
    await store.ready;
    expect(store.settings.value.cardSize).toBe('medium');
    await store.set('cardSize', 'large');
    expect(store.settings.value.cardSize).toBe('large');
    expect(await db.settings.get('cardSize')).toEqual({ key: 'cardSize', value: 'large' });
    // A size it doesn't have changes nothing.
    await store.set('cardSize', 'huge' as never);
    expect(store.settings.value.cardSize).toBe('large');
  });

  test('keeps a change in the settings table', async () => {
    const first = createSettings();
    await first.ready;
    await first.set('textSize', 1.3);
    await first.set('lineNumbers', true);
    await first.set('spellcheck', false);
    expect(first.settings.value).toMatchObject({
      textSize: 1.3,
      lineNumbers: true,
      spellcheck: false,
    });
    expect(await db.settings.get('textSize')).toEqual({ key: 'textSize', value: 1.3 });
    expect(await db.settings.get('lineNumbers')).toEqual({ key: 'lineNumbers', value: true });

    // A new visit reads them back.
    const second = createSettings();
    await second.ready;
    expect(second.settings.value).toEqual({
      ...DEFAULT_SETTINGS,
      textSize: 1.3,
      lineNumbers: true,
      spellcheck: false,
    });
  });

  // Red/blue audit of 14 December 2026, A1: `Object.hasOwn` reads ['pageColor'] as 'pageColor', so
  // such a row passed as a setting, was held only to "a boolean", and sorted after the real row.
  test('ignores a row whose key is a list naming a setting', async () => {
    await db.settings.clear();
    await db.settings.bulkPut([
      { key: 'textSize', value: 1.3 },
      { key: ['textSize'], value: true },
      { key: ['pageColor'], value: true },
      { key: ['personalDictionary'], value: true },
      { key: ['keySound'], value: false },
    ] as never);
    const { settings, ready } = createSettings();
    await ready;
    expect(settings.value.textSize).toBe(1.3);
    expect(settings.value.pageColor).toBe(DEFAULT_SETTINGS.pageColor);
    expect(settings.value.personalDictionary).toEqual(DEFAULT_SETTINGS.personalDictionary);
    expect(settings.value.keySound).toBe(DEFAULT_SETTINGS.keySound);
    await db.settings.clear();
  });

  test('ignores an unknown or malformed value', async () => {
    await db.settings.bulkPut([
      { key: 'textSize', value: 2 },
      { key: 'spellcheck', value: 'yes' },
      { key: 'matchSystem', value: 1 },
      { key: 'lineNumbers', value: null },
      { key: 'toString', value: true },
      { key: 'bogus', value: true },
      { key: 'strict', value: true },
    ]);
    const store = createSettings();
    await store.ready;
    expect(store.settings.value).toEqual({ ...DEFAULT_SETTINGS, strict: true });

    // set() ignores them too: nothing changes and nothing is written.
    const set = store.set as (key: string, value: unknown) => Promise<void>;
    await set('textSize', 1.2);
    await set('textSize', '1.3');
    await set('spellcheck', 'no');
    await set('bogus', true);
    await set('constructor', true);
    expect(store.settings.value).toEqual({ ...DEFAULT_SETTINGS, strict: true });
    expect(await db.settings.get('bogus')).toEqual({ key: 'bogus', value: true }); // the old row, untouched
    expect((await db.settings.get('textSize'))?.value).toBe(2);
    expect(await db.settings.get('constructor')).toBeUndefined();
  });

  test('accepts each of the five text sizes', async () => {
    expect([...TEXT_SIZES]).toEqual([0.9, 1, 1.15, 1.3, 1.5]);
    const store = createSettings();
    await store.ready;
    for (const size of TEXT_SIZES) {
      await store.set('textSize', size);
      expect(store.settings.value.textSize).toBe(size);
    }
  });

  test('a change made while the table is still being read is not overwritten by it', async () => {
    await db.settings.put({ key: 'lineNumbers', value: false });
    await db.settings.put({ key: 'strict', value: true });
    const store = createSettings();
    // Before the read finishes.
    const changed = store.set('lineNumbers', true);
    await store.ready;
    await changed;
    expect(store.settings.value).toMatchObject({ lineNumbers: true, strict: true });
    expect((await db.settings.get('lineNumbers'))?.value).toBe(true);
  });

  test('works from memory when the database is unavailable', async () => {
    const toArray = vi.spyOn(db.settings, 'toArray').mockRejectedValue(new Error('no database'));
    const put = vi.spyOn(db.settings, 'put').mockRejectedValue(new Error('no database'));
    try {
      const store = createSettings();
      await store.ready;
      expect(store.settings.value).toEqual(DEFAULT_SETTINGS);
      await expect(store.set('strict', true)).resolves.toBeUndefined();
      expect(store.settings.value.strict).toBe(true);
    } finally {
      toArray.mockRestore();
      put.mockRestore();
    }
  });

  test('keeps the defaults when what was read is not a list of rows', async () => {
    // A merge that throws must not reject `ready`: the page waits on it to apply anything.
    const toArray = vi.spyOn(db.settings, 'toArray').mockResolvedValue(42 as never);
    try {
      const store = createSettings();
      await expect(store.ready).resolves.toBeUndefined();
      expect(store.settings.value).toEqual(DEFAULT_SETTINGS);
      expect(store.read.value).toBe(false);
    } finally {
      toArray.mockRestore();
    }
  });

  test('says whether the table was read', async () => {
    const store = createSettings();
    expect(store.read.value).toBe(false);
    await store.ready;
    expect(store.read.value).toBe(true);

    const toArray = vi.spyOn(db.settings, 'toArray').mockRejectedValue(new Error('no database'));
    try {
      const failed = createSettings();
      await failed.ready;
      expect(failed.read.value).toBe(false);
    } finally {
      toArray.mockRestore();
    }
  });

  test('skips a damaged row and keeps the others', async () => {
    const toArray = vi
      .spyOn(db.settings, 'toArray')
      .mockResolvedValue([null, { key: 'strict', value: true }, 7] as never);
    try {
      const store = createSettings();
      await store.ready;
      expect(store.settings.value).toEqual({ ...DEFAULT_SETTINGS, strict: true });
      expect(store.read.value).toBe(true);
    } finally {
      toArray.mockRestore();
    }
  });
});
