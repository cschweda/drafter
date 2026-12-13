import type { ThreadInfo } from '@drafter/outline';
import { describe, expect, test } from 'vitest';
import {
  COLOR_BY_CHOICES,
  choicesFor,
  effectiveColorBy,
  legendOf,
  valueSuffix,
} from '../app/strip/color-by';

const thread = (key: string, label: string, name: string | null, color = 'blue'): ThreadInfo =>
  ({ key, label, name, color, chosen: false, units: 1 }) as ThreadInfo;
const INFO = [thread('a', 'A', 'The heist'), thread('c', 'C', null, 'green')];

describe('the choices', () => {
  test('are named as the design has them', () => {
    expect(COLOR_BY_CHOICES.map((c) => c.words)).toEqual([
      'Scene color',
      'Inside or outside',
      'Day or night',
      'Thread',
    ]);
  });

  test('a play offers only Scene color and Thread, and shows Scene color for a stored place or time', () => {
    expect(choicesFor(true).map((c) => c.value)).toEqual(['scene', 'thread']);
    expect(choicesFor(false)).toHaveLength(4);
    expect(effectiveColorBy('time', true)).toBe('scene');
    expect(effectiveColorBy('inside', true)).toBe('scene');
    expect(effectiveColorBy('thread', true)).toBe('thread');
    expect(effectiveColorBy('time', false)).toBe('time');
  });
});

describe('legendOf', () => {
  test('inside or outside: only values in use, in the fixed order', () => {
    const legend = legendOf([['none'], ['outside'], ['inside'], ['inside']], 'inside', []);
    expect(legend.map((e) => e.words)).toEqual(['Inside', 'Outside', 'None']);
    expect(legend.map((e) => e.token)).toEqual([
      'var(--place-inside)',
      'var(--place-outside)',
      'var(--place-none)',
    ]);
  });

  test('day or night', () => {
    expect(legendOf([['other'], ['night'], ['day']], 'time', []).map((e) => e.words)).toEqual([
      'Day',
      'Night',
      'Other',
    ]);
  });

  test('threads by first appearance, then No thread; named and colored from the info', () => {
    const legend = legendOf([[], ['c', 'a'], ['a']], 'thread', INFO);
    expect(legend.map((e) => e.words)).toEqual(['C', 'A · The heist', 'No thread']);
    expect(legend[1]?.token).toBe('#4a86d9');
    expect(legend[2]?.token).toBe('var(--thread-none)');
  });

  test('nothing in use, nothing in the legend', () => {
    expect(legendOf([], 'time', [])).toEqual([]);
  });
});

describe('valueSuffix', () => {
  test('places and times', () => {
    expect(valueSuffix(['inside'], 'inside', [])).toBe('inside');
    expect(valueSuffix(['both'], 'inside', [])).toBe('both inside and outside');
    expect(valueSuffix(['none'], 'inside', [])).toBe('no inside or outside');
    expect(valueSuffix(['night'], 'time', [])).toBe('night');
    expect(valueSuffix(['other'], 'time', [])).toBe('other time');
  });

  test('threads list every one', () => {
    expect(valueSuffix(['a', 'c'], 'thread', INFO)).toBe('threads A and C');
    expect(valueSuffix(['a'], 'thread', INFO)).toBe('thread A');
    expect(valueSuffix(['a', 'c', 'x'], 'thread', INFO)).toBe('threads A, C and x');
    expect(valueSuffix([], 'thread', INFO)).toBe('no thread');
  });
});
