// Cuts the Selectric II clips in `sounds/selectric/` out of secretmojo's recording on Freesound
// ("Typewriter, IBM Selectric II", https://freesound.org/people/secretmojo/sounds/224012/, CC0).
// Run by hand, only when the clips are chosen again:
//
//   node apps/web/scripts/selectric-cut.mjs path/to/224012_82274-hq.mp3
//
// It needs ffmpeg, and it refuses any file but the one the README names (by its SHA-256). The
// whole recording is decoded to mono 16-bit PCM at 44.1 kHz, and each clip is copied out of it
// unchanged; scripts/key-sound.mjs does the trimming, fading, and levelling when it builds the
// app's script from the clips.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const TARGET = join(here, '../sounds/selectric');

export const SOURCE_SHA256 = '07a7b323775cc6dd85b66282913afec9291afa6b0af4b1c8174b11f1809e857d';

/**
 * Each clip: where it starts in the recording and how long it is, in seconds. Chosen by ear by the
 * maintainer on 2026-12-15, from candidates found by their loudness; the numbers keep their
 * places, so a gap is a clip that went.
 */
export const CUTS = {
  'key-01': [17.68, 0.16],
  'key-02': [25.04, 0.175],
  'key-03': [26.04, 0.185],
  'key-04': [30.025, 0.17],
  'key-05': [30.215, 0.15],
  'key-06': [30.69, 0.17],
  'key-07': [31.755, 0.165],
  'key-08': [31.95, 0.17],
  'key-09': [37.835, 0.17],
  'key-10': [38.175, 0.165],
  'key-11': [38.59, 0.17],
  'key-12': [40.785, 0.175],
  'key-13': [45.705, 0.175],
  'key-14': [49.955, 0.18],
  'space-01': [16.05, 0.09],
  'space-02': [17.485, 0.145],
  'space-03': [42.08, 0.135],
  'space-04': [48.225, 0.1],
  'space-06': [64.545, 0.095],
  'space-09': [75.73, 0.11],
  'space-10': [82.9, 0.11],
  'space-11': [90.385, 0.14],
  // Spaces 05, 07, 08, and 12 were chosen too, but were next to silent beside the rest, so they
  // went (a space bar that made no sound one time in three). A line end at 38.59 s is the same
  // moment as key-11, so it isn't cut twice.
  'return-01': [24.21, 0.13],
  'return-02': [35.795, 0.135],
  'return-03': [41.28, 0.135],
  'return-04': [47.36, 0.115],
  'return-05': [49.085, 0.11],
  'return-06': [51.045, 0.115],
  'return-07': [63.85, 0.135],
  'return-08': [68.5, 0.105],
  'return-09': [78.4, 0.47],
  'return-10': [84.38, 0.2],
  'return-11': [86.185, 0.115],
  'return-12': [96.24, 0.135],
  'return-13': [102.63, 0.11],
  'return-14': [107.02, 0.115],
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const source = process.argv[2];
  if (!source) throw new Error('Name the downloaded recording: 224012_82274-hq.mp3.');
  const sum = createHash('sha256').update(readFileSync(source)).digest('hex');
  if (sum !== SOURCE_SHA256)
    throw new Error(`Not the recording the README names (SHA-256 ${sum}).`);
  const work = mkdtempSync(join(tmpdir(), 'selectric-'));
  try {
    const whole = join(work, 'whole.wav');
    const ffmpeg = (...args) =>
      execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
    ffmpeg('-i', source, '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', whole);
    for (const [name, [start, length]] of Object.entries(CUTS))
      ffmpeg(
        '-ss',
        String(start),
        '-t',
        String(length),
        '-i',
        whole,
        '-c:a',
        'pcm_s16le',
        '-map_metadata',
        '-1',
        '-fflags',
        '+bitexact',
        '-flags:a',
        '+bitexact',
        join(TARGET, `${name}.wav`),
      );
    process.stdout.write(`Cut ${Object.keys(CUTS).length} clips into ${TARGET}.\n`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
