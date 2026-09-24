/**
 * @module domain/mapping/constants
 * Constants for sonification mapping.
 * Every value cites AG-SDS-003 (Sonification Design Spec).
 */

import type { ScaleType, VoiceId } from '../model/types';

// ── Pitch & MIDI constants (AG-SDS-003 §3.1, §3.2) ──

/** MIDI note for C2 (deep bass register, ~65 Hz) */
export const MIDI_C2 = 36;

/** MIDI note for C3 (fundamental low register, ~131 Hz) */
export const MIDI_C3 = 48;

/** MIDI note for C6 (fundamental high register, ~1047 Hz) */
export const MIDI_C6 = 84;

/** MIDI note for C7 (bright treble register, ~2093 Hz) */
export const MIDI_C7 = 96;

/** Standard tuning frequency for A4 in Hz */
export const A4_FREQUENCY = 440;

/** MIDI note number for A4 */
export const A4_MIDI = 69;

/** C2 frequency in Hz (approx 65.41 Hz) */
export const FREQ_C2 = A4_FREQUENCY * Math.pow(2, (MIDI_C2 - A4_MIDI) / 12);

/** C3 frequency in Hz (approx 130.81 Hz) */
export const FREQ_C3 = A4_FREQUENCY * Math.pow(2, (MIDI_C3 - A4_MIDI) / 12);

/** C6 frequency in Hz (approx 1046.50 Hz) */
export const FREQ_C6 = A4_FREQUENCY * Math.pow(2, (MIDI_C6 - A4_MIDI) / 12);

/** C7 frequency in Hz (approx 2093.00 Hz) */
export const FREQ_C7 = A4_FREQUENCY * Math.pow(2, (MIDI_C7 - A4_MIDI) / 12);

// ── Stereo pan constants (AG-SDS-003 §3.1) ──

/** Maximum left stereo pan */
export const PAN_MIN = -0.9;

/** Maximum right stereo pan */
export const PAN_MAX = 0.9;

// ── Slope chirp constants (AG-SDS-003 §3.6) ──

/** Normalized slope deadzone below which no glide is applied */
export const SLOPE_FLAT_THRESHOLD = 0.02;

/** Maximum slope chirp excursion in semitones */
export const MAX_CHIRP_SEMITONES = 3;

/** Slope multiplier to convert normalized slope to semitone glide */
export const SLOPE_MULTIPLIER = 24;

/** Slope chirp glide duration in milliseconds */
export const SLOPE_GLIDE_DURATION_MS = 40;

// ── Overview timing constants (AG-SDS-003 §4.2) ──

export const OVERVIEW_MIN_SLOT_MS = 55;
export const OVERVIEW_MAX_SLOT_MS = 180;
export const OVERVIEW_BASE_SLOT_FACTOR = 3200;

export const OVERVIEW_MIN_TOTAL_MS = 2800;
export const OVERVIEW_MAX_TOTAL_MS = 12000;

// ── Scale intervals from root in semitones (AG-SDS-003 §3.2) ──

/**
 * Major Pentatonic: C, D, E, G, A
 * 5 pitch classes per octave.
 * Over 3 octaves (C3 to C6 inclusive): 5 * 3 + 1 = 16 steps.
 */
export const PENTATONIC_INTERVALS: readonly number[] = [0, 2, 4, 7, 9];

/**
 * Diatonic (Major): C, D, E, F, G, A, B
 * 7 pitch classes per octave.
 * Over 3 octaves (C3 to C6 inclusive): 7 * 3 + 1 = 22 steps.
 */
export const DIATONIC_INTERVALS: readonly number[] = [0, 2, 4, 5, 7, 9, 11];

/**
 * Chromatic: All 12 semitones
 * 12 pitch classes per octave.
 * Over 3 octaves (C3 to C6 inclusive): 12 * 3 + 1 = 37 steps.
 */
export const CHROMATIC_INTERVALS: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export const SCALE_INTERVALS: Record<ScaleType, readonly number[]> = {
  pentatonic: PENTATONIC_INTERVALS,
  diatonic: DIATONIC_INTERVALS,
  chromatic: CHROMATIC_INTERVALS,
};

// ── Multi-series register bias (AG-SDS-003 §3.3) ──

export interface VoiceRegister {
  readonly minMidi: number;
  readonly maxMidi: number;
}

export const VOICE_CONCURRENT_REGISTERS: Record<VoiceId, VoiceRegister> = {
  'crystal-bell': { minMidi: 48, maxMidi: 84 }, // C3–C6
  'hollow-woodblock': { minMidi: 48, maxMidi: 84 }, // C3–C6
  'acoustic-bass': { minMidi: 36, maxMidi: 72 }, // C2–C5 (-12 st)
  reed: { minMidi: 60, maxMidi: 84 }, // C4–C6 (+12 st)
  'glass-pad': { minMidi: 48, maxMidi: 84 }, // C3–C6
  'plucked-string': { minMidi: 48, maxMidi: 84 }, // C3–C6
};

/** Solo mode: Fundamental 3-octave range (C3–C6) */
export const SOLO_REGISTER: VoiceRegister = {
  minMidi: MIDI_C3,
  maxMidi: MIDI_C6,
};
