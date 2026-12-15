import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { KeySound } from '../settings/settings';

// Typewriter sounds (the maintainer, 2026-11-03: "a fun toggle ... to hear a typewriter click
// ... and a bell when moving to the next line in source. Again -- off by default"), in one of two
// sounds (Settings → Typewriter sound):
//
// - Manual: a key's clack for each character typed or deleted in the Source pane, and the carriage
//   bell for Enter. Made with the Web Audio API, from noise and two tones: no audio file.
// - Electric (the maintainer, 2026-12-15: "replace with selectric"): clips of a real IBM Selectric
//   II, from a CC0 recording, a strike for each key going down, with Space, Enter, and Backspace
//   their own (a Selectric's key makes no sound coming up, so there is no release). The clips are
//   in one of the app's own scripts (sounds/selectric.ts, made by scripts/key-sound.mjs), loaded
//   when first needed.
//
// Either way nothing is fetched from anywhere else, and it works offline. The context is made on
// the first key, which is the interaction a browser asks for before a page may make a sound; if
// the browser has no Web Audio, or holds it suspended, there is simply no sound.

type AudioContextConstructor = new () => AudioContext;

function audioContextConstructor(): AudioContextConstructor | undefined {
  const scope = globalThis as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return scope.AudioContext ?? scope.webkitAudioContext;
}

export interface KeySounds {
  /** A key's clack. */
  key(): void;
  /** The carriage bell, at a new line. */
  bell(): void;
  close(): void;
}

/** The two sounds, in one lazily made context. */
export function createKeySounds(Constructor = audioContextConstructor()): KeySounds {
  let context: AudioContext | undefined;
  let noise: AudioBuffer | undefined;

  function open(): AudioContext | undefined {
    if (context) return context;
    if (!Constructor) return undefined;
    try {
      context = new Constructor();
      if (context.state === 'suspended') Promise.resolve(context.resume()).catch(() => {});
      // 40 ms of noise, made once: each clack is a slice of it, filtered and shaped.
      const length = Math.ceil(context.sampleRate * 0.04);
      noise = context.createBuffer(1, length, context.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      context = undefined;
    }
    return context;
  }

  return {
    key() {
      const ctx = open();
      if (!ctx || !noise) return;
      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      // A key and its typebar: a bright click with a little body, each a touch different.
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800 + Math.random() * 900;
      filter.Q.value = 1.2;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.5, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start(now);
      source.stop(now + 0.04);
    },
    bell() {
      const ctx = open();
      if (!ctx) return;
      const now = ctx.currentTime;
      // A small bell: a high tone and its overtone, struck and left to ring.
      for (const [frequency, level] of [
        [2093, 0.22],
        [5274, 0.08],
      ] as const) {
        const tone = ctx.createOscillator();
        tone.type = 'sine';
        tone.frequency.value = frequency;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(level, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
        tone.connect(gain).connect(ctx.destination);
        tone.start(now);
        tone.stop(now + 0.95);
      }
    },
    close() {
      const held = context;
      context = undefined;
      noise = undefined;
      if (held) Promise.resolve(held.close()).catch(() => {});
    },
  };
}

/** A key of the Electric sound: Space, Enter, and Backspace have their own recordings. */
export type KeyClip = 'key' | 'space' | 'enter' | 'backspace';

/** The recordings: base64 of mono 16-bit PCM, as sounds/selectric.ts has them. */
export interface KeyRecordings {
  RATE: number;
  CLIPS: Readonly<Record<KeyClip, { down: readonly string[]; up: readonly string[] }>>;
}

export interface KeyboardSounds {
  /** A key going down; false when it made no sound (the recordings aren't in yet, or there is no audio). */
  down(clip: KeyClip): boolean;
  /** The same key coming up. */
  up(clip: KeyClip): void;
  close(): void;
}

/** The samples of one recording, from -1 to 1. */
export function samplesOf(base64: string): Float32Array<ArrayBuffer> {
  const bytes = atob(base64);
  const samples = new Float32Array(bytes.length >> 1);
  for (let i = 0; i < samples.length; i++) {
    const value = bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8);
    samples[i] = (value >= 0x8000 ? value - 0x10000 : value) / 0x8000;
  }
  return samples;
}

/**
 * The Electric sound, in one lazily made context. The recordings are loaded at the first key, so
 * a key pressed before they are in makes no sound; they are a script of the app's own, so that is
 * a moment, once.
 */
export function createKeyboardSounds(
  Constructor = audioContextConstructor(),
  load: () => Promise<KeyRecordings> = () => import('./sounds/selectric'),
): KeyboardSounds {
  let context: AudioContext | undefined;
  let output: GainNode | undefined;
  let clips: Record<KeyClip, { down: AudioBuffer[]; up: AudioBuffer[] }> | undefined;
  let asked = false;

  function open(): AudioContext | undefined {
    if (!context && Constructor) {
      try {
        context = new Constructor();
        output = context.createGain();
        output.gain.value = 0.6;
        output.connect(context.destination);
      } catch {
        context = undefined;
        output = undefined;
      }
    }
    if (context?.state === 'suspended') Promise.resolve(context.resume()).catch(() => {});
    if (context && !asked) {
      asked = true;
      const made = context;
      load()
        .then(({ RATE, CLIPS }) => {
          // Closed while the recordings were on their way.
          if (context !== made) return;
          const buffer = (base64: string) => {
            const samples = samplesOf(base64);
            const held = made.createBuffer(1, Math.max(1, samples.length), RATE);
            held.getChannelData(0).set(samples);
            return held;
          };
          const next = {} as Record<KeyClip, { down: AudioBuffer[]; up: AudioBuffer[] }>;
          for (const key of Object.keys(CLIPS) as KeyClip[])
            next[key] = { down: CLIPS[key].down.map(buffer), up: CLIPS[key].up.map(buffer) };
          clips = next;
        })
        .catch(() => {
          // No recordings, so no sound; the next key asks again.
          asked = false;
        });
    }
    return context;
  }

  function play(clip: KeyClip, phase: 'down' | 'up'): boolean {
    const ctx = open();
    const from = clips?.[clip][phase];
    if (!ctx || !output || !from?.length) return false;
    try {
      const source = ctx.createBufferSource();
      source.buffer = from[Math.floor(Math.random() * from.length)] ?? null;
      // No two strikes quite alike, and a release a little under its press.
      source.playbackRate.value = 0.985 + Math.random() * 0.03;
      const gain = ctx.createGain();
      gain.gain.value = phase === 'down' ? 1 : 0.7;
      source.connect(gain).connect(output);
      source.start();
      return true;
    } catch {
      // No sound for this key.
      return false;
    }
  }

  return {
    down: (clip) => play(clip, 'down'),
    up: (clip) => {
      play(clip, 'up');
    },
    close() {
      const held = context;
      context = undefined;
      output = undefined;
      clips = undefined;
      asked = false;
      if (held) Promise.resolve(held.close()).catch(() => {});
    },
  };
}

/** Whether a key press is one that types, deletes, or starts a new line, as a typewriter's would sound. */
export function soundFor(event: KeyboardEvent): 'key' | 'bell' | null {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.key === 'Enter') return 'bell';
  if (event.key === 'Backspace' || event.key === 'Delete' || event.key === 'Tab') return 'key';
  if (event.key === ' ' || [...event.key].length === 1) return 'key';
  return null;
}

/** Which of the Electric sound's recordings a key that sounds plays. */
export function clipFor(event: KeyboardEvent): KeyClip | null {
  const which = soundFor(event);
  if (!which) return null;
  if (which === 'bell') return 'enter';
  if (event.key === ' ') return 'space';
  if (event.key === 'Backspace' || event.key === 'Delete') return 'backspace';
  return 'key';
}

let shared: { sounds: KeySounds; keyboard: KeyboardSounds } | null = null;
/**
 * The app's one pair of sound makers. Every document opened builds its editor's extensions anew,
 * and a pair made for each left an AudioContext running for every script opened with sounds on,
 * none ever closed: thirty opened, thirty running (red/blue audit of 14 December 2026, A2). One
 * pair serves them all, so there are two contexts at most, one for each sound.
 */
export function sharedSounds(): { sounds: KeySounds; keyboard: KeyboardSounds } {
  shared ??= { sounds: createKeySounds(), keyboard: createKeyboardSounds() };
  return shared;
}

/**
 * The Source pane's typewriter sounds, while `sound()` names one (Settings → Typewriter sounds,
 * off by default, and Typewriter sound): Manual's clack for each key that types and its bell for
 * Enter, or Electric's press and release. A key held down sounds Electric's press once, as a key
 * does. The page's own handling of the key is untouched.
 */
export function keySounds(
  sound: () => KeySound | null,
  sounds: KeySounds = sharedSounds().sounds,
  keyboard: KeyboardSounds = sharedSounds().keyboard,
): Extension {
  /** The keys now down that sounded, each with the recording its release answers. */
  const down = new Map<string, KeyClip>();
  return EditorView.domEventHandlers({
    keydown(event) {
      const chosen = sound();
      if (!chosen) return false;
      if (chosen === 'manual') {
        const which = soundFor(event);
        if (which === 'bell') sounds.bell();
        else if (which === 'key') sounds.key();
        return false;
      }
      const clip = clipFor(event);
      if (!clip || event.repeat) return false;
      // A press that made no sound has no release to answer it.
      const id = event.code || event.key;
      if (keyboard.down(clip)) down.set(id, clip);
      else down.delete(id);
      return false;
    },
    keyup(event) {
      const id = event.code || event.key;
      const clip = down.get(id);
      down.delete(id);
      if (clip && sound() === 'electric') keyboard.up(clip);
      return false;
    },
    // A key let go somewhere else never comes up here.
    blur() {
      down.clear();
      return false;
    },
  });
}
