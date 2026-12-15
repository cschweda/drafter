// @vitest-environment jsdom
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { describe, expect, test, vi } from 'vitest';
import {
  clipFor,
  createKeyboardSounds,
  createKeySounds,
  type KeyboardSounds,
  type KeySounds,
  keySounds,
  samplesOf,
  sharedSounds,
  soundFor,
} from '../app/editor/key-sounds';
import { CLIPS, RATE } from '../app/editor/sounds/selectric';
import type { KeySound } from '../app/settings/settings';

// Typewriter sounds (Settings → Typewriter sounds, off by default), in the sound Settings →
// Typewriter sound names. Manual: a clack for each key that types, the bell for Enter. Electric:
// a recorded press and release for each key. Nothing at all while it's off, and nothing from a
// shortcut.

const press = (key: string, extra: Partial<KeyboardEventInit> = {}) =>
  new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra });

describe('which keys sound', () => {
  test('a character, a space, Backspace, Delete, and Tab clack; Enter rings the bell', () => {
    for (const key of ['a', 'Z', '7', ' ', '.', 'é', 'Backspace', 'Delete', 'Tab'])
      expect(soundFor(press(key)), key).toBe('key');
    expect(soundFor(press('Enter'))).toBe('bell');
  });

  test('a shortcut, an arrow, or an input method’s key makes no sound', () => {
    for (const event of [
      press('s', { ctrlKey: true }),
      press('k', { metaKey: true }),
      press('1', { altKey: true }),
      press('ArrowLeft'),
      press('Shift'),
      press('Escape'),
      press('a', { isComposing: true }),
    ])
      expect(soundFor(event), event.key).toBeNull();
  });
});

describe('the Source pane', () => {
  function editor(sound: () => KeySound | null, ready: () => boolean = () => true) {
    const played: string[] = [];
    const sounds: KeySounds = {
      key: () => played.push('key'),
      bell: () => played.push('bell'),
      close: () => {},
    };
    const keyboard: KeyboardSounds = {
      down: (clip) => {
        if (!ready()) return false;
        played.push(`${clip} down`);
        return true;
      },
      up: (clip) => played.push(`${clip} up`),
      close: () => {},
    };
    const parent = document.createElement('div');
    document.body.append(parent);
    const view = new EditorView({
      state: EditorState.create({ doc: '', extensions: [keySounds(sound, sounds, keyboard)] }),
      parent,
    });
    return { view, played };
  }
  const release = (key: string, code: string) =>
    new KeyboardEvent('keyup', { key, code, bubbles: true, cancelable: true });

  test('Electric plays each key’s press and its release, Space, Enter, and Backspace their own', () => {
    const { view, played } = editor(() => 'electric');
    const keys = [
      ['a', 'KeyA'],
      [' ', 'Space'],
      ['Enter', 'Enter'],
      ['Backspace', 'Backspace'],
    ] as const;
    for (const [key, code] of keys) {
      view.contentDOM.dispatchEvent(press(key, { code }));
      view.contentDOM.dispatchEvent(release(key, code));
    }
    expect(played).toEqual([
      'key down',
      'key up',
      'space down',
      'space up',
      'enter down',
      'enter up',
      'backspace down',
      'backspace up',
    ]);
    view.destroy();
  });

  test('Electric sounds a held key once, and nothing for a shortcut, an arrow, or its release', () => {
    const { view, played } = editor(() => 'electric');
    view.contentDOM.dispatchEvent(press('a', { code: 'KeyA' }));
    view.contentDOM.dispatchEvent(press('a', { code: 'KeyA', repeat: true }));
    view.contentDOM.dispatchEvent(press('a', { code: 'KeyA', repeat: true }));
    view.contentDOM.dispatchEvent(release('a', 'KeyA'));
    view.contentDOM.dispatchEvent(press('s', { code: 'KeyS', metaKey: true }));
    view.contentDOM.dispatchEvent(release('s', 'KeyS'));
    view.contentDOM.dispatchEvent(press('ArrowDown', { code: 'ArrowDown' }));
    view.contentDOM.dispatchEvent(release('ArrowDown', 'ArrowDown'));
    expect(played).toEqual(['key down', 'key up']);
    view.destroy();
  });

  test('a key let go after the sound is turned off, or after focus left, makes no release', () => {
    let sound: KeySound | null = 'electric';
    const { view, played } = editor(() => sound);
    view.contentDOM.dispatchEvent(press('a', { code: 'KeyA' }));
    sound = null;
    view.contentDOM.dispatchEvent(release('a', 'KeyA'));
    sound = 'electric';
    view.contentDOM.dispatchEvent(press('b', { code: 'KeyB' }));
    view.contentDOM.dispatchEvent(new FocusEvent('blur'));
    view.contentDOM.dispatchEvent(release('b', 'KeyB'));
    expect(played).toEqual(['key down', 'key down']);
    view.destroy();
  });

  test('a key pressed before the recordings are in makes no sound, and no release either', () => {
    let ready = false;
    const { view, played } = editor(
      () => 'electric',
      () => ready,
    );
    view.contentDOM.dispatchEvent(press('a', { code: 'KeyA' }));
    ready = true;
    view.contentDOM.dispatchEvent(release('a', 'KeyA'));
    view.contentDOM.dispatchEvent(press('b', { code: 'KeyB' }));
    view.contentDOM.dispatchEvent(release('b', 'KeyB'));
    expect(played).toEqual(['key down', 'key up']);
    view.destroy();
  });

  test('sounds only while the setting is on, and leaves the key to the editor', () => {
    let on = false;
    const { view, played } = editor(() => (on ? 'manual' : null));
    for (const key of ['a', 'Enter']) view.contentDOM.dispatchEvent(press(key));
    expect(played).toEqual([]);
    on = true;
    const enter = press('Enter');
    view.contentDOM.dispatchEvent(press('a'));
    view.contentDOM.dispatchEvent(enter);
    view.contentDOM.dispatchEvent(press('ArrowDown'));
    expect(played).toEqual(['key', 'bell']);
    // The handler said nothing was handled, so CodeMirror's own Enter still runs.
    expect(enter.defaultPrevented).toBe(false);
    view.destroy();
  });
});

describe('the sounds themselves', () => {
  test('make nothing without Web Audio, and never throw', () => {
    const sounds = createKeySounds(undefined);
    expect(() => {
      sounds.key();
      sounds.bell();
      sounds.close();
    }).not.toThrow();
  });

  test('build a clack and a two-tone bell, with no audio file, in one context', () => {
    const made: string[] = [];
    let contexts = 0;
    const param = () => ({
      value: 0,
      setValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
    });
    const node = (kind: string) => {
      made.push(kind);
      const n: Record<string, unknown> = {
        connect: () => n,
        start: () => {},
        stop: () => {},
        frequency: param(),
        Q: param(),
        gain: param(),
      };
      return n;
    };
    class FakeContext {
      state = 'running';
      sampleRate = 8000;
      currentTime = 0;
      destination = {};
      constructor() {
        contexts++;
      }
      createBuffer(_c: number, length: number) {
        return { getChannelData: () => new Float32Array(length) };
      }
      createBufferSource = () => node('noise');
      createBiquadFilter = () => node('filter');
      createGain = () => node('gain');
      createOscillator = () => node('tone');
      resume = async () => {};
      close = async () => {};
    }
    const sounds = createKeySounds(FakeContext as unknown as new () => AudioContext);
    sounds.key();
    sounds.key();
    sounds.bell();
    expect(contexts).toBe(1);
    expect(made.filter((k) => k === 'noise')).toHaveLength(2);
    expect(made.filter((k) => k === 'tone')).toHaveLength(2);
    sounds.close();
  });
});

describe('the Electric sound', () => {
  test('which recording a key plays', () => {
    expect(clipFor(press('a'))).toBe('key');
    expect(clipFor(press('Tab'))).toBe('key');
    expect(clipFor(press(' '))).toBe('space');
    expect(clipFor(press('Enter'))).toBe('enter');
    expect(clipFor(press('Backspace'))).toBe('backspace');
    expect(clipFor(press('Delete'))).toBe('backspace');
    expect(clipFor(press('s', { ctrlKey: true }))).toBeNull();
    expect(clipFor(press('ArrowUp'))).toBeNull();
  });

  test('every recording starts at its strike, stays in range, and is a fraction of a second', () => {
    expect(RATE).toBe(44100);
    expect(CLIPS.key.down).toHaveLength(14);
    // A Selectric's key sounds going down; there is nothing to play when it comes up.
    for (const { up } of Object.values(CLIPS)) expect(up).toEqual([]);
    for (const [key, { down, up }] of Object.entries(CLIPS)) {
      for (const clip of [...down, ...up]) {
        const samples = samplesOf(clip);
        expect(samples.length / RATE, key).toBeGreaterThan(0.03);
        // The longest is a line end's carriage, under half a second.
        expect(samples.length / RATE, key).toBeLessThan(0.5);
        const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
        // Levelled together, and none so quiet it might as well be silent.
        expect(peak, key).toBeGreaterThan(0.08);
        expect(peak, key).toBeLessThanOrEqual(1);
        // The strike is within a millisecond of the start, so the sound comes with the key.
        const strike = samples.findIndex((value) => Math.abs(value) >= peak / 10);
        expect(strike / RATE, key).toBeLessThan(0.001);
        // Faded to nothing at both ends, so no clip starts or stops on a click.
        expect(samples[0]).toBe(0);
        expect(samples[samples.length - 1]).toBe(0);
      }
    }
  });

  test('makes nothing without Web Audio, and never throws', () => {
    const sounds = createKeyboardSounds(undefined);
    expect(() => {
      sounds.down('key');
      sounds.up('key');
      sounds.close();
    }).not.toThrow();
  });

  test('loads the recordings once, at the first key, and then plays them in one context', async () => {
    let contexts = 0;
    let loads = 0;
    const started: number[] = [];
    class FakeContext {
      state = 'running';
      destination = {};
      constructor() {
        contexts++;
      }
      createBuffer(_channels: number, length: number) {
        const data = new Float32Array(length);
        return { length, getChannelData: () => data };
      }
      createBufferSource() {
        const source = {
          buffer: null as { length: number } | null,
          playbackRate: { value: 1 },
          connect: (to: unknown) => to,
          start: () => started.push(source.buffer?.length ?? 0),
        };
        return source;
      }
      createGain() {
        const gain = { gain: { value: 1 }, connect: (to: unknown) => to };
        return gain;
      }
      resume = async () => {};
      close = async () => {};
    }
    const sounds = createKeyboardSounds(
      FakeContext as unknown as new () => AudioContext,
      async () => {
        loads++;
        return { RATE, CLIPS };
      },
    );
    // Before the recordings are in: no sound, and no second load.
    expect(sounds.down('key')).toBe(false);
    expect(sounds.down('key')).toBe(false);
    expect(started).toEqual([]);
    await Promise.resolve();
    await Promise.resolve();
    expect(sounds.down('backspace')).toBe(true);
    // No recording of a key coming up, so its release is silent.
    sounds.up('backspace');
    expect(contexts).toBe(1);
    expect(loads).toBe(1);
    expect(started).toEqual([samplesOf(CLIPS.backspace.down[0]).length]);
    sounds.close();
  });

  test('recordings that can’t be loaded mean no sound, and the next key asks again', async () => {
    let loads = 0;
    class FakeContext {
      state = 'running';
      destination = {};
      createGain = () => ({ gain: { value: 1 }, connect: (to: unknown) => to });
      resume = async () => {};
      close = async () => {};
    }
    const sounds = createKeyboardSounds(
      FakeContext as unknown as new () => AudioContext,
      async () => {
        loads++;
        throw new Error('offline');
      },
    );
    expect(() => sounds.down('key')).not.toThrow();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    sounds.down('key');
    expect(loads).toBe(2);
    sounds.close();
  });
});

// Red/blue audit of 14 December 2026, A2: each document opened made its own sound makers, and so
// its own AudioContext, none ever closed.
describe('one pair of sound makers for every document', () => {
  test('two editors made without their own share the app’s pair', () => {
    expect(sharedSounds()).toBe(sharedSounds());
    const clacks = vi.spyOn(sharedSounds().sounds, 'key').mockImplementation(() => {});
    for (let i = 0; i < 2; i++) {
      const parent = document.createElement('div');
      document.body.append(parent);
      const view = new EditorView({
        state: EditorState.create({ doc: '', extensions: [keySounds(() => 'manual')] }),
        parent,
      });
      view.contentDOM.dispatchEvent(press('a'));
      view.destroy();
    }
    expect(clacks).toHaveBeenCalledTimes(2);
    clacks.mockRestore();
  });
});
