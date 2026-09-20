/**
 * @module domain/mapping/pitch
 * Pitch and MIDI mapping functions per AG-SDS-003 §3.2.
 * Pure functions — zero browser dependencies.
 */

import type { ScaleMode, ScaleType } from '../model/types';
import {
  A4_FREQUENCY,
  A4_MIDI,
  FREQ_C3,
  MIDI_C3,
  MIDI_C6,
  SCALE_INTERVALS,
} from './constants';

export interface ValueToMidiOptions {
  readonly scaleType?: ScaleType;
  readonly scaleMode?: ScaleMode;
  readonly minMidi?: number;
  readonly maxMidi?: number;
  readonly rootMidi?: number;
}

/**
 * Normalizes a value to [0, 1] relative to domain [yMin, yMax].
 *
 * Spec (AG-SDS-003 §3.2):
 * 1. Normalize: n = (v - y_min) / (y_max - y_min) -> [0, 1]
 *    (if y_max == y_min, n = 0.5)
 *    If S.scale == 'log' and y_min > 0:
 *      n = (log10(v) - log10(y_min)) / (log10(y_max) - log10(y_min))
 * 2. Clamp: n = clamp(n, 0, 1)
 */
export function normalizeValue(
  value: number,
  yMin: number,
  yMax: number,
  scaleMode: ScaleMode = 'linear'
): number {
  if (!Number.isFinite(value) || !Number.isFinite(yMin) || !Number.isFinite(yMax)) {
    return 0.5;
  }

  // Constant series: return 0.5
  if (yMax === yMin) {
    return 0.5;
  }

  // Ensure yMin < yMax
  const lo = Math.min(yMin, yMax);
  const hi = Math.max(yMin, yMax);

  let n: number;

  if (scaleMode === 'log' && lo > 0 && value > 0) {
    const logLo = Math.log10(lo);
    const logHi = Math.log10(hi);
    const logVal = Math.log10(value);
    n = (logVal - logLo) / (logHi - logLo);
  } else {
    n = (value - lo) / (hi - lo);
  }

  if (isNaN(n)) {
    return 0.5;
  }

  return Math.max(0, Math.min(1, n));
}

// ── Scale notes cache ──
const scaleNotesCache = new Map<string, readonly number[]>();

/**
 * Generates all quantized MIDI notes for a given scale within [minMidi, maxMidi].
 *
 * Over 3 octaves (C3 to C6, 48..84):
 * - Pentatonic: 16 notes (5 per octave + top root)
 * - Diatonic: 22 notes (7 per octave + top root)
 * - Chromatic: 37 notes (12 per octave + top root)
 */
export function generateScaleNotes(
  scaleType: ScaleType,
  rootMidi: number = MIDI_C3,
  minMidi: number = MIDI_C3,
  maxMidi: number = MIDI_C6
): readonly number[] {
  const cacheKey = `${scaleType}:${rootMidi}:${minMidi}:${maxMidi}`;
  const cached = scaleNotesCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const intervals = SCALE_INTERVALS[scaleType];
  const notesSet = new Set<number>();

  // Determine octave range to cover [minMidi, maxMidi]
  const lowestOctave = Math.floor((minMidi - rootMidi) / 12) - 1;
  const highestOctave = Math.ceil((maxMidi - rootMidi) / 12) + 1;

  for (let oct = lowestOctave; oct <= highestOctave; oct++) {
    const octBase = rootMidi + oct * 12;
    for (const interval of intervals) {
      const note = octBase + interval;
      if (note >= minMidi && note <= maxMidi) {
        notesSet.add(note);
      }
    }
  }

  const sortedNotes = Array.from(notesSet).sort((a, b) => a - b);
  scaleNotesCache.set(cacheKey, sortedNotes);
  return sortedNotes;
}

/**
 * Snaps a raw MIDI pitch to the nearest note in the selected scale.
 * Ties break toward the higher note to guarantee monotonic non-decreasing output.
 *
 * Invariant:
 * ∀ v1 >= v2 ⟹ snapToScale(v1) >= snapToScale(v2)
 * ∀ v ⟹ snapToScale(v) ∈ selectedScale
 */
export function snapToScale(
  rawMidi: number,
  scaleType: ScaleType,
  options?: {
    rootMidi?: number;
    minMidi?: number;
    maxMidi?: number;
  }
): number {
  const rootMidi = options?.rootMidi ?? MIDI_C3;
  const minMidi = options?.minMidi ?? MIDI_C3;
  const maxMidi = options?.maxMidi ?? MIDI_C6;

  if (rawMidi === Infinity) {
    return maxMidi;
  }
  if (!Number.isFinite(rawMidi)) {
    return minMidi;
  }

  const notes = generateScaleNotes(scaleType, rootMidi, minMidi, maxMidi);
  if (notes.length === 0) {
    return Math.round(Math.max(minMidi, Math.min(maxMidi, rawMidi)));
  }

  const firstNote = notes[0]!;
  if (rawMidi <= firstNote) {
    return firstNote;
  }

  const lastNote = notes[notes.length - 1]!;
  if (rawMidi >= lastNote) {
    return lastNote;
  }

  // Binary search for adjacent notes
  let low = 0;
  let high = notes.length - 1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const midVal = notes[mid]!;

    if (midVal === rawMidi) {
      return midVal;
    }

    if (midVal < rawMidi) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  // low is the index of the first note > rawMidi, high is low - 1
  const noteBelow = notes[high] ?? firstNote;
  const noteAbove = notes[low] ?? lastNote;

  const midpoint = (noteBelow + noteAbove) / 2;
  // Tie-break toward higher note ensures monotonic non-decreasing behavior
  return rawMidi >= midpoint ? noteAbove : noteBelow;
}

/**
 * Maps a series data value to a quantized MIDI note number.
 *
 * Full pipeline per AG-SDS-003 §3.2:
 * 1. Normalize value to [0, 1]
 * 2. Clamp
 * 3. Map to raw MIDI: minMidi + n * (maxMidi - minMidi)
 * 4. Quantize to scale (default: pentatonic)
 */
export function valueToMidi(
  value: number,
  yMin: number,
  yMax: number,
  options?: ValueToMidiOptions
): number {
  const minMidi = options?.minMidi ?? MIDI_C3;
  const maxMidi = options?.maxMidi ?? MIDI_C6;
  const scaleType = options?.scaleType ?? 'pentatonic';
  const scaleMode = options?.scaleMode ?? 'linear';
  const rootMidi = options?.rootMidi ?? minMidi;

  const n = normalizeValue(value, yMin, yMax, scaleMode);
  const rawMidi = minMidi + n * (maxMidi - minMidi);

  return snapToScale(rawMidi, scaleType, { rootMidi, minMidi, maxMidi });
}

/**
 * Converts a MIDI note number to frequency in Hertz using equal temperament (A4 = 440 Hz).
 *
 * Formula: f = 440 * 2^((m - 69) / 12)
 */
export function midiToFrequency(midiNote: number): number {
  if (!Number.isFinite(midiNote)) {
    return FREQ_C3;
  }
  // Clamp to valid MIDI note range [0, 127] (approx 8.18 Hz to 12.5 kHz)
  const clampedNote = Math.max(0, Math.min(127, midiNote));
  return A4_FREQUENCY * Math.pow(2, (clampedNote - A4_MIDI) / 12);
}
