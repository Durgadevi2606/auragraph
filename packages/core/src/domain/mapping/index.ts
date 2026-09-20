/**
 * @module domain/mapping
 * Pure mapping functions: values to MIDI/frequency, index to stereo pan,
 * slope chirps, overview timing, and register bias.
 *
 * PURE — no browser globals.
 * Every magic number cites AG-SDS-003 (Sonification Design Spec).
 */

export * from './constants';
export * from './pitch';
export * from './pan';
export * from './slope';
export * from './timing';
export * from './registers';
