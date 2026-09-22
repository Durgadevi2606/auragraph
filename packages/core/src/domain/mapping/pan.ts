/**
 * @module domain/mapping/pan
 * Stereo panning mapping per AG-SDS-003 §3.1 and §9 (i18n / RTL).
 * Pure functions — zero browser dependencies.
 */

import { PAN_MAX, PAN_MIN } from './constants';

export interface IndexToPanOptions {
  /** When true, mirrors pan for right-to-left reading order (AG-SDS-003 §9) */
  readonly isRtl?: boolean;
  /** When true, disables stereo panning for single-speaker/mono listening (Mono-Safe mode) */
  readonly monoSafe?: boolean;
}

/**
 * Maps a data point index to a stereo pan position in [-0.9, +0.9].
 *
 * Invariant (AG-QA-012 §3.2):
 * ∀ i < j ⟹ pan(i) <= pan(j) (LTR), and pan ∈ [-0.9, +0.9]
 *
 * @param index 0-based point index within series
 * @param totalPoints total number of data points in series
 * @param options optional RTL and Mono-Safe flags
 */
export function indexToPan(
  index: number,
  totalPoints: number,
  options?: IndexToPanOptions,
): number {
  // Mono-Safe mode locks pan to center
  if (options?.monoSafe) {
    return 0;
  }

  // Single point or empty series: center
  if (!Number.isFinite(totalPoints) || totalPoints <= 1) {
    return 0;
  }

  // Ensure index is valid finite number and clamped to valid range
  const validIndex = Number.isFinite(index) ? index : 0;
  const clampedIndex = Math.max(0, Math.min(totalPoints - 1, validIndex));

  const t = clampedIndex / (totalPoints - 1);

  let pan: number;
  if (options?.isRtl) {
    // RTL: left-to-right is reversed; start at +0.9 (right) and move to -0.9 (left)
    pan = PAN_MAX - t * (PAN_MAX - PAN_MIN);
  } else {
    // LTR: start at -0.9 (left) and move to +0.9 (right)
    pan = PAN_MIN + t * (PAN_MAX - PAN_MIN);
  }

  // Bound to exact range and round to 4 decimals to eliminate floating point noise
  const clampedPan = Math.max(PAN_MIN, Math.min(PAN_MAX, pan));
  return Math.round(clampedPan * 10000) / 10000;
}
