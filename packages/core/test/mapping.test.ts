import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  A4_FREQUENCY,
  A4_MIDI,
  CHROMATIC_INTERVALS,
  DIATONIC_INTERVALS,
  FREQ_C3,
  FREQ_C6,
  MIDI_C3,
  MIDI_C6,
  PAN_MAX,
  PAN_MIN,
  PENTATONIC_INTERVALS,
  SLOPE_FLAT_THRESHOLD,
  calculateOverviewTiming,
  computeSlopeChirp,
  generateScaleNotes,
  getVoiceRegister,
  indexToPan,
  midiToFrequency,
  normalizeValue,
  snapToScale,
  valueToMidi,
} from '../src/domain/mapping';

describe('AG-5: Mapping Domain Math', () => {
  // ── Normalization ──
  describe('normalizeValue', () => {
    it('normalizes linear values between [yMin, yMax]', () => {
      expect(normalizeValue(0, 0, 100)).toBe(0);
      expect(normalizeValue(50, 0, 100)).toBe(0.5);
      expect(normalizeValue(100, 0, 100)).toBe(1);
    });

    it('clamps values below yMin to 0', () => {
      expect(normalizeValue(-20, 0, 100)).toBe(0);
    });

    it('clamps values above yMax to 1', () => {
      expect(normalizeValue(150, 0, 100)).toBe(1);
    });

    it('returns 0.5 for constant series (yMin === yMax)', () => {
      expect(normalizeValue(42, 42, 42)).toBe(0.5);
      expect(normalizeValue(0, 0, 0)).toBe(0.5);
    });

    it('handles reversed domains gracefully (yMin > yMax)', () => {
      expect(normalizeValue(25, 100, 0)).toBe(0.25);
    });

    it('normalizes log-scale values when valid', () => {
      // log10(1) = 0, log10(10) = 1, log10(100) = 2
      // For 10 in [1, 100]: (1 - 0) / (2 - 0) = 0.5
      expect(normalizeValue(10, 1, 100, 'log')).toBeCloseTo(0.5, 5);
      expect(normalizeValue(1, 1, 100, 'log')).toBeCloseTo(0.0, 5);
      expect(normalizeValue(100, 1, 100, 'log')).toBeCloseTo(1.0, 5);
    });

    it('handles non-positive values on log scale without NaN or Infinity', () => {
      const resultZero = normalizeValue(0, 1, 100, 'log');
      expect(Number.isFinite(resultZero)).toBe(true);
      expect(resultZero).toBe(0);

      const resultNeg = normalizeValue(-5, 1, 100, 'log');
      expect(Number.isFinite(resultNeg)).toBe(true);
      expect(resultNeg).toBe(0);
    });

    it('returns 0.5 for non-finite inputs', () => {
      expect(normalizeValue(NaN, 0, 100)).toBe(0.5);
      expect(normalizeValue(50, NaN, 100)).toBe(0.5);
      expect(normalizeValue(50, 0, Infinity)).toBe(0.5);
    });
  });

  // ── Scale Note Generation ──
  describe('generateScaleNotes', () => {
    it('generates 16 notes for pentatonic scale over 3 octaves (C3 to C6)', () => {
      const notes = generateScaleNotes('pentatonic', MIDI_C3, MIDI_C3, MIDI_C6);
      expect(notes).toHaveLength(16);
      expect(notes[0]).toBe(MIDI_C3); // 48 (C3)
      expect(notes[notes.length - 1]).toBe(MIDI_C6); // 84 (C6)

      // Expected notes in C pentatonic (C, D, E, G, A):
      // Octave 0: 48, 50, 52, 55, 57
      // Octave 1: 60, 62, 64, 67, 69
      // Octave 2: 72, 74, 76, 79, 81
      // Octave 3 root: 84
      expect(notes).toEqual([
        48, 50, 52, 55, 57,
        60, 62, 64, 67, 69,
        72, 74, 76, 79, 81,
        84,
      ]);
    });

    it('generates 22 notes for diatonic scale over 3 octaves (C3 to C6)', () => {
      const notes = generateScaleNotes('diatonic', MIDI_C3, MIDI_C3, MIDI_C6);
      expect(notes).toHaveLength(22);
      expect(notes[0]).toBe(48);
      expect(notes[notes.length - 1]).toBe(84);
    });

    it('generates 37 notes for chromatic scale over 3 octaves (C3 to C6)', () => {
      const notes = generateScaleNotes('chromatic', MIDI_C3, MIDI_C3, MIDI_C6);
      expect(notes).toHaveLength(37);
      expect(notes[0]).toBe(48);
      expect(notes[notes.length - 1]).toBe(84);
      // All semitones present
      for (let m = 48; m <= 84; m++) {
        expect(notes).toContain(m);
      }
    });
  });

  // ── Scale Snapping ──
  describe('snapToScale', () => {
    it('snaps exact scale note to itself', () => {
      expect(snapToScale(48, 'pentatonic')).toBe(48);
      expect(snapToScale(52, 'pentatonic')).toBe(52);
      expect(snapToScale(84, 'pentatonic')).toBe(84);
    });

    it('snaps in-between pitch to nearest pentatonic note', () => {
      // 49 is between 48 (C3) and 50 (D3). Midpoint is 49. Ties break up -> 50
      expect(snapToScale(49, 'pentatonic')).toBe(50);
      // 48.6 is distance 0.6 from 48 and 1.4 from 50 -> snaps to 48
      expect(snapToScale(48.6, 'pentatonic')).toBe(48);
      // 49.2 is distance 1.2 from 48 and 0.8 from 50 -> snaps to 50
      expect(snapToScale(49.2, 'pentatonic')).toBe(50);
      // 51 is between 50 (D3) and 52 (E3). Midpoint is 51 -> breaks up to 52
      expect(snapToScale(51, 'pentatonic')).toBe(52);
      // 53 is between 52 (E3) and 55 (G3). Midpoint is 53.5. 53 < 53.5 -> snaps to 52
      expect(snapToScale(53, 'pentatonic')).toBe(52);
      expect(snapToScale(54, 'pentatonic')).toBe(55);
    });

    it('clamps values below minMidi and above maxMidi', () => {
      expect(snapToScale(20, 'pentatonic')).toBe(48);
      expect(snapToScale(100, 'pentatonic')).toBe(84);
    });

    it('snaps chromatic scale to nearest integer semitone', () => {
      expect(snapToScale(60.2, 'chromatic')).toBe(60);
      expect(snapToScale(60.7, 'chromatic')).toBe(61);
    });

    it('handles non-finite inputs safely', () => {
      expect(snapToScale(NaN, 'pentatonic')).toBe(48);
      expect(snapToScale(Infinity, 'pentatonic')).toBe(84);
      expect(snapToScale(-Infinity, 'pentatonic')).toBe(48);
    });
  });

  // ── valueToMidi ──
  describe('valueToMidi', () => {
    it('maps minimum value to lowest note (C3 = 48)', () => {
      expect(valueToMidi(0, 0, 100)).toBe(48);
    });

    it('maps maximum value to highest note (C6 = 84)', () => {
      expect(valueToMidi(100, 0, 100)).toBe(84);
    });

    it('maps midpoint to middle of pentatonic scale', () => {
      // Midpoint raw is 48 + 0.5 * 36 = 66.
      // In pentatonic: nearest notes are 64 (E4) and 67 (G4). Midpoint is 65.5.
      // 66 >= 65.5 -> snaps to 67 (G4).
      expect(valueToMidi(50, 0, 100)).toBe(67);
    });

    it('respects custom registers for multi-series bias', () => {
      // Bass register: C2 to C5 (36 to 72)
      const bassLow = valueToMidi(0, 0, 100, { minMidi: 36, maxMidi: 72 });
      const bassHigh = valueToMidi(100, 0, 100, { minMidi: 36, maxMidi: 72 });
      expect(bassLow).toBe(36);
      expect(bassHigh).toBe(72);
    });
  });

  // ── Frequency Conversion ──
  describe('midiToFrequency', () => {
    it('converts A4 (69) to exactly 440 Hz', () => {
      expect(midiToFrequency(A4_MIDI)).toBe(440);
    });

    it('converts C3 (48) to ~130.81 Hz', () => {
      expect(midiToFrequency(MIDI_C3)).toBeCloseTo(130.81, 1);
    });

    it('converts C6 (84) to ~1046.50 Hz', () => {
      expect(midiToFrequency(MIDI_C6)).toBeCloseTo(1046.50, 1);
    });

    it('preserves octave ratio of 2:1', () => {
      const c3 = midiToFrequency(48);
      const c4 = midiToFrequency(60);
      const c5 = midiToFrequency(72);
      const c6 = midiToFrequency(84);

      expect(c4 / c3).toBeCloseTo(2.0, 5);
      expect(c5 / c4).toBeCloseTo(2.0, 5);
      expect(c6 / c5).toBeCloseTo(2.0, 5);
    });

    it('handles non-finite input safely by falling back to C3', () => {
      expect(midiToFrequency(NaN)).toBeCloseTo(130.81, 1);
    });
  });

  // ── Stereo Pan ──
  describe('indexToPan', () => {
    it('maps first point to -0.9 (full left) and last to +0.9 (full right) in LTR', () => {
      expect(indexToPan(0, 10)).toBe(-0.9);
      expect(indexToPan(9, 10)).toBe(0.9);
    });

    it('maps midpoint to 0.0 (center)', () => {
      expect(indexToPan(2, 5)).toBe(0);
    });

    it('returns 0.0 for a single point series', () => {
      expect(indexToPan(0, 1)).toBe(0);
      expect(indexToPan(0, 0)).toBe(0);
    });

    it('returns 0.0 when monoSafe is enabled', () => {
      expect(indexToPan(0, 10, { monoSafe: true })).toBe(0);
      expect(indexToPan(9, 10, { monoSafe: true })).toBe(0);
    });

    it('mirrors pan when RTL is enabled (+0.9 to -0.9)', () => {
      expect(indexToPan(0, 10, { isRtl: true })).toBe(0.9);
      expect(indexToPan(9, 10, { isRtl: true })).toBe(-0.9);
    });

    it('clamps out of bounds index values safely', () => {
      expect(indexToPan(-5, 10)).toBe(-0.9);
      expect(indexToPan(20, 10)).toBe(0.9);
    });
  });

  // ── Slope Chirp ──
  describe('computeSlopeChirp', () => {
    it('returns 0 semitones when slope is below flat threshold (< 0.02)', () => {
      // yCurrent - yPrev = 1, yRange = 100 -> slope = 0.01 < 0.02
      const result = computeSlopeChirp(51, 50, 100);
      expect(result.semitones).toBe(0);
      expect(result.durationMs).toBe(0);
    });

    it('computes positive chirp for upward slope', () => {
      // slope = 10 / 100 = 0.1 -> chirp = 0.1 * 24 = 2.4 semitones
      const result = computeSlopeChirp(60, 50, 100);
      expect(result.semitones).toBe(2.4);
      expect(result.durationMs).toBe(40);
    });

    it('computes negative chirp for downward slope', () => {
      // slope = -10 / 100 = -0.1 -> chirp = -2.4 semitones
      const result = computeSlopeChirp(40, 50, 100);
      expect(result.semitones).toBe(-2.4);
      expect(result.durationMs).toBe(40);
    });

    it('clamps chirp to max ±3 semitones', () => {
      // slope = 50 / 100 = 0.5 -> 0.5 * 24 = 12 -> clamped to 3
      const resultHigh = computeSlopeChirp(100, 50, 100);
      expect(resultHigh.semitones).toBe(3);

      const resultLow = computeSlopeChirp(0, 50, 100);
      expect(resultLow.semitones).toBe(-3);
    });

    it('returns 0 chirp when either value is null (gap handling)', () => {
      expect(computeSlopeChirp(null, 50, 100).semitones).toBe(0);
      expect(computeSlopeChirp(50, null, 100).semitones).toBe(0);
      expect(computeSlopeChirp(null, null, 100).semitones).toBe(0);
    });

    it('returns 0 chirp for non-positive or non-finite range', () => {
      expect(computeSlopeChirp(50, 40, 0).semitones).toBe(0);
      expect(computeSlopeChirp(50, 40, -10).semitones).toBe(0);
    });
  });

  // ── Overview Timing ──
  describe('calculateOverviewTiming', () => {
    it('calculates slot and total duration within bounds', () => {
      // For 32 points: ideal slot is 3200 / 32 = 100 ms.
      // Total raw = 32 * 100 = 3200 ms (within 2800..12000).
      const timing = calculateOverviewTiming(32, 1.0);
      expect(timing.slotMs).toBe(100);
      expect(timing.totalDurationMs).toBe(3200);
    });

    it('clamps slot duration to minimum 55 ms for dense charts', () => {
      // For 100 points: 3200 / 100 = 32 ms -> clamped to 55 ms
      const timing = calculateOverviewTiming(100, 1.0);
      expect(timing.slotMs).toBe(55);
      expect(timing.totalDurationMs).toBe(5500);
    });

    it('clamps slot duration to maximum 180 ms for sparse charts', () => {
      // For 5 points: 3200 / 5 = 640 ms -> clamped to 180 ms.
      // Total raw = 5 * 180 = 900 ms -> clamped to minimum 2800 ms.
      const timing = calculateOverviewTiming(5, 1.0);
      expect(timing.slotMs).toBe(180);
      expect(timing.totalDurationMs).toBe(2800);
    });

    it('scales total duration inversely with speed multiplier', () => {
      const normal = calculateOverviewTiming(32, 1.0);
      const fast = calculateOverviewTiming(32, 2.0);
      expect(fast.totalDurationMs).toBe(Math.round(normal.totalDurationMs / 2));
    });
  });

  // ── Multi-series Register Window ──
  describe('getVoiceRegister', () => {
    it('returns solo register C3-C6 for all voices when not concurrent', () => {
      expect(getVoiceRegister('crystal-bell', false)).toEqual({
        minMidi: 48,
        maxMidi: 84,
      });
      expect(getVoiceRegister('acoustic-bass', false)).toEqual({
        minMidi: 48,
        maxMidi: 84,
      });
    });

    it('returns biased register window when concurrent is true', () => {
      // Bass biased down by 12 st (C2 to C5: 36 to 72)
      expect(getVoiceRegister('acoustic-bass', true)).toEqual({
        minMidi: 36,
        maxMidi: 72,
      });
      // Reed biased up by 12 st (C4 to C6: 60 to 84)
      expect(getVoiceRegister('reed', true)).toEqual({
        minMidi: 60,
        maxMidi: 84,
      });
      // Crystal Bell is full range C3 to C6 (48 to 84)
      expect(getVoiceRegister('crystal-bell', true)).toEqual({
        minMidi: 48,
        maxMidi: 84,
      });
    });
  });

  // ── Property-Based Tests (fast-check) ──
  describe('Property Tests (AG-QA-012 §3.2)', () => {
    it('Pitch monotonicity: higher values never produce lower pitches', () => {
      fc.assert(
        fc.property(
          fc.double({ min: -1e6, max: 1e6, noNaN: true }),
          fc.double({ min: -1e6, max: 1e6, noNaN: true }),
          fc.double({ min: -1e6, max: 1e6, noNaN: true }),
          fc.double({ min: -1e6, max: 1e6, noNaN: true }),
          fc.constantFrom('pentatonic', 'diatonic', 'chromatic' as const),
          (v1, v2, yA, yB, scale) => {
            const yMin = Math.min(yA, yB);
            const yMax = Math.max(yA, yB);
            const midi1 = valueToMidi(v1, yMin, yMax, { scaleType: scale });
            const midi2 = valueToMidi(v2, yMin, yMax, { scaleType: scale });

            if (v1 > v2) {
              expect(midi1).toBeGreaterThanOrEqual(midi2);
            } else if (v1 < v2) {
              expect(midi1).toBeLessThanOrEqual(midi2);
            } else {
              expect(midi1).toBe(midi2);
            }
          }
        ),
        { numRuns: 1000 }
      );
    });

    it('Pitch bounds: MIDI pitch is always within specified register bounds', () => {
      fc.assert(
        fc.property(
          fc.double({ min: -1e7, max: 1e7, noNaN: true }),
          fc.double({ min: -1e6, max: 1e6, noNaN: true }),
          fc.double({ min: -1e6, max: 1e6, noNaN: true }),
          fc.constantFrom('pentatonic', 'diatonic', 'chromatic' as const),
          (v, yA, yB, scale) => {
            const yMin = Math.min(yA, yB);
            const yMax = Math.max(yA, yB);
            const midi = valueToMidi(v, yMin, yMax, { scaleType: scale });
            expect(midi).toBeGreaterThanOrEqual(MIDI_C3);
            expect(midi).toBeLessThanOrEqual(MIDI_C6);
          }
        ),
        { numRuns: 500 }
      );
    });

    it('Scale membership: ∀ v ⟹ snapToScale(v) ∈ selectedScale', () => {
      const pentatonicNotes = new Set(
        generateScaleNotes('pentatonic', MIDI_C3, MIDI_C3, MIDI_C6)
      );
      const diatonicNotes = new Set(
        generateScaleNotes('diatonic', MIDI_C3, MIDI_C3, MIDI_C6)
      );
      const chromaticNotes = new Set(
        generateScaleNotes('chromatic', MIDI_C3, MIDI_C3, MIDI_C6)
      );

      fc.assert(
        fc.property(
          fc.double({ min: 0, max: 127, noNaN: true }),
          fc.constantFrom('pentatonic', 'diatonic', 'chromatic' as const),
          (rawMidi, scale) => {
            const snapped = snapToScale(rawMidi, scale);
            if (scale === 'pentatonic') {
              expect(pentatonicNotes.has(snapped)).toBe(true);
            } else if (scale === 'diatonic') {
              expect(diatonicNotes.has(snapped)).toBe(true);
            } else {
              expect(chromaticNotes.has(snapped)).toBe(true);
            }
          }
        ),
        { numRuns: 500 }
      );
    });

    it('Pan monotonicity and bounds: ∀ i < j ⟹ pan(i) <= pan(j) and pan ∈ [-0.9, 0.9]', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 2, max: 200 }),
          (totalPoints) => {
            let prevPan = -1.0;
            for (let i = 0; i < totalPoints; i++) {
              const pan = indexToPan(i, totalPoints);
              expect(pan).toBeGreaterThanOrEqual(PAN_MIN);
              expect(pan).toBeLessThanOrEqual(PAN_MAX);
              expect(pan).toBeGreaterThanOrEqual(prevPan);
              prevPan = pan;
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('Determinism: same inputs produce identical mapping outputs', () => {
      fc.assert(
        fc.property(
          fc.double({ min: -1e6, max: 1e6, noNaN: true }),
          fc.double({ min: -1e6, max: 1e6, noNaN: true }),
          fc.double({ min: -1e6, max: 1e6, noNaN: true }),
          (val, yA, yB) => {
            const yMin = Math.min(yA, yB);
            const yMax = Math.max(yA, yB);
            const r1 = valueToMidi(val, yMin, yMax);
            const r2 = valueToMidi(val, yMin, yMax);
            expect(r1).toBe(r2);

            const f1 = midiToFrequency(r1);
            const f2 = midiToFrequency(r2);
            expect(f1).toBe(f2);
          }
        ),
        { numRuns: 300 }
      );
    });

    it('Null and safety: frequency is always a finite positive number', () => {
      fc.assert(
        fc.property(
          fc.double(),
          (midi) => {
            const freq = midiToFrequency(midi);
            expect(Number.isFinite(freq)).toBe(true);
            expect(freq).toBeGreaterThan(0);
          }
        ),
        { numRuns: 300 }
      );
    });

    it('Duration bounds: 2.8s <= totalDurationMs * speed <= 12s for any n >= 1', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 10000 }),
          fc.double({ min: 0.5, max: 3.0, noNaN: true }),
          (n, speed) => {
            const timing = calculateOverviewTiming(n, speed);
            const unscaledTotal = timing.totalDurationMs * speed;
            // Allow slight rounding tolerance (±10ms) from Math.round
            expect(unscaledTotal).toBeGreaterThanOrEqual(2790);
            expect(unscaledTotal).toBeLessThanOrEqual(12010);
          }
        ),
        { numRuns: 500 }
      );
    });
  });
});
