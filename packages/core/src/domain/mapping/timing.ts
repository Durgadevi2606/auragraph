/**
 * @module domain/mapping/timing
 * Tier 1 Overview timing calculation per AG-SDS-003 §4.2.
 * Pure functions — zero browser dependencies.
 */

import {
  OVERVIEW_BASE_SLOT_FACTOR,
  OVERVIEW_MAX_SLOT_MS,
  OVERVIEW_MAX_TOTAL_MS,
  OVERVIEW_MIN_SLOT_MS,
  OVERVIEW_MIN_TOTAL_MS,
} from './constants';

export interface OverviewTiming {
  /** Duration of each time slot in milliseconds */
  readonly slotMs: number;
  /** Total duration of overview playback in milliseconds */
  readonly totalDurationMs: number;
}

/**
 * Calculates adaptive slot duration and total duration for Tier 1 Overview.
 *
 * Spec (AG-SDS-003 §4.2):
 * slot_ms = clamp(55, 3200 / n, 180)
 * D_total = clamp(2800, n * slot_ms, 12000) / speed
 *
 * Invariant (AG-QA-012 §3.2):
 * 2.8 s <= totalDurationMs * speed <= 12 s for any n >= 1
 *
 * @param pointCount Number of data points in series (n)
 * @param speed Playback speed multiplier (default 1.0, allowed 0.5..3.0)
 */
export function calculateOverviewTiming(
  pointCount: number,
  speed: number = 1.0
): OverviewTiming {
  const n = Math.max(1, Number.isFinite(pointCount) ? Math.floor(pointCount) : 1);
  const validSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1.0;

  const idealSlot = OVERVIEW_BASE_SLOT_FACTOR / n;
  const slotMs = Math.round(
    Math.max(OVERVIEW_MIN_SLOT_MS, Math.min(OVERVIEW_MAX_SLOT_MS, idealSlot))
  );

  const rawTotal = n * slotMs;
  const clampedTotal = Math.max(
    OVERVIEW_MIN_TOTAL_MS,
    Math.min(OVERVIEW_MAX_TOTAL_MS, rawTotal)
  );

  const totalDurationMs = Math.round(clampedTotal / validSpeed);

  return {
    slotMs,
    totalDurationMs,
  };
}
