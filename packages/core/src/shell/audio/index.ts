/**
 * @module shell/audio
 * Voice synthesis, earcon library, mixing bus, limiter, and context lifecycle.
 * IMPURE — uses Web Audio API.
 *
 * Safety rules (AG-SDS-003 §8, AG-REV-001 §S-9):
 * - >= 8 ms attack, >= 10 ms release on every voice (no clicks)
 * - Master DynamicsCompressorNode limiter
 * - -3 dBFS ceiling verified by offline render
 * - No sustained energy in 2–5 kHz irritation band above -20 dB
 * - AudioContext created ONLY on user gesture
 * - On visibilitychange to hidden: suspend and stop
 */

export * from './context';
export * from './bus';
export * from './voices';
export * from './earcons';
export * from './realize';
export * from './drone';
export * from './calibration';
export * from './pool';
