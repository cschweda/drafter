import { db } from '../storage/db';
import { DEFINITIONS_SOURCE, isTheFile } from './source';

// Where the downloaded dictionary is kept (definitions design §7.2): one row in IndexedDB's
// `definitions` table, on drafter.dev and the desktop alike, holding the file as published (still
// gzipped). Only the pinned file is ever stored, and Remove deletes the row.
//
// The row holds the bytes as an ArrayBuffer, not a Blob: Safari can't put a Blob in IndexedDB in a
// private window ("Error preparing Blob/File data to be stored in object store"), and the file is
// read whole into the worker anyway. Builds before v0.29.0's release stored a Blob, so a row may
// still hold one, and it is read as it is.

export interface DefinitionsRow {
  /** Always 'w1913': one dictionary, one row. */
  key: string;
  edition: string;
  sha256: string;
  bytes: ArrayBuffer | Blob;
  added: number;
}

const KEY = 'w1913';

/** What the row keeps of `bytes`: a buffer of its own, exactly the file's length. */
export function storable(bytes: Uint8Array): ArrayBuffer {
  return (bytes as Uint8Array<ArrayBuffer>).slice().buffer;
}

/** A row's bytes, whichever way it was stored. */
export async function storedBytes(kept: ArrayBuffer | Blob): Promise<Uint8Array> {
  return new Uint8Array(kept instanceof Blob ? await kept.arrayBuffer() : kept);
}

/** Stores the pinned file; refuses anything else. */
export async function saveDefinitions(bytes: Uint8Array): Promise<void> {
  if (!(await isTheFile(bytes)))
    throw new Error('The downloaded dictionary isn’t the expected file.');
  try {
    await db.definitions.put({
      key: KEY,
      edition: DEFINITIONS_SOURCE.edition,
      sha256: DEFINITIONS_SOURCE.sha256,
      bytes: storable(bytes),
      added: Date.now(),
    });
  } catch (cause) {
    // The browser's own words ("QuotaExceededError", "UnknownError: Error preparing…") tell a
    // writer nothing; these say what happened and what it means.
    throw new Error(
      'Couldn’t keep the dictionary in this browser’s storage. There may be no room for it.',
      { cause },
    );
  }
}

/** Whether the pinned edition is stored (a row of another edition counts as not). */
export async function hasDefinitions(): Promise<boolean> {
  const row = await db.definitions.get(KEY);
  return !!row && row.sha256 === DEFINITIONS_SOURCE.sha256;
}

/** The stored file's bytes, checked again, or null. */
export async function readDefinitions(): Promise<Uint8Array | null> {
  const row = await db.definitions.get(KEY);
  if (!row || row.sha256 !== DEFINITIONS_SOURCE.sha256) return null;
  const bytes = await storedBytes(row.bytes);
  return (await isTheFile(bytes)) ? bytes : null;
}

export async function removeDefinitions(): Promise<void> {
  await db.definitions.delete(KEY);
}
