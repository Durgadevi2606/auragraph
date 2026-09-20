/**
 * @module domain/mapping/slope
 * Slope chirp (first derivative) mapping per AG-SDS-003 §3.6.
 * Pure functions — zero browser dependencies.
 */

import {
  MAX_CHIRP_SEMITONES,
  SLOPE_FLAT_THRESHOLD,
  SLOPE_GLIDE_DURATION_MS,
  SLOPE_MULTIPLIER,
} from './constants';

export interface SlopeChirpResult {
  /** Semitones of glide (-3 to +3) */
  readonly semitones: number;
  /** Glide duration in milliseconds (always 40 ms when non-zero) */
  readonly durationMs: number;
}

/**
 * Computes the pitch glide (chirp) in semitones based on the normalized first derivative.
 *
 * Spec (AG-SDS-003 §3.6):
 * slope = (y[i] - y[i-1]) / y_range           // normalized
 * if |slope| < flat_threshold (default 0.02): chirp = flat (no glide)
 * else: glide over 40 ms by clamp(slope * 24, -3, +3) semitones
 *
 * Rising = upward micro-swoop, falling = downward, flat = steady.
 * Gaps (null values) produce 0 glide.
 */
export function computeSlopeChirp(
  yCurrent: number | null,
  yPrev: number | null,
  yRange: number,
  options?: { flatThreshold?: number }
): SlopeChirpResult {
  // Gaps or missing data: no glide
  if (
    yCurrent === null ||
    yPrev === null ||
    !Number.isFinite(yCurrent) ||
    !Number.isFinite(yPrev) ||
    !Number.isFinite(yRange) ||
    yRange <= 0
  ) {
    return { semitones: 0, durationMs: 0 };
  }

  const slope = (yCurrent - yPrev) / yRange;
  const threshold = options?.flatThreshold ?? SLOPE_FLAT_THRESHOLD;

  if (Math.abs(slope) < threshold) {
    return { semitones: 0, durationMs: 0 };
  }

  const rawChirp = slope * SLOPE_MULTIPLIER;
  const clampedChirp = Math.max(
    -MAX_CHIRP_SEMITONES,
    Math.min(MAX_CHIRP_SEMITONES, rawChirp)
  );

  return {
    semitones: Math.round(clampedChirp * 100) / 100,
    durationMs: SLOPE_GLIDE_DURATION_MS,
  };
}
