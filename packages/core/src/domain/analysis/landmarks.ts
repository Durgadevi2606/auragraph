/**
 * @module domain/analysis/landmarks
 * Landmark detection per AG-SDS-003 §4.3 and §3.5.
 * Pure functions — zero browser dependencies.
 */

import type { Landmark, LandmarkType, Series, SeriesStats } from '../model/types';
import { computeStats } from './stats';

export const MAX_LANDMARKS_DEFAULT = 12;
export const MIN_PROMINENCE_THRESHOLD = 0.05; // 5% of range

/**
 * Computes topographic prominence for a local peak.
 * Prominence is the height of the peak relative to the lowest contour line
 * encircling it but containing no higher peak.
 */
function computePeakProminence(
  values: readonly (number | null)[],
  peakIndex: number,
  range: number
): number {
  if (range <= 0) return 0;
  const peakVal = values[peakIndex]!;

  // Left scan
  let leftMin = peakVal;
  for (let i = peakIndex - 1; i >= 0; i--) {
    const v = values[i];
    if (v == null) continue;
    if (v > peakVal) break;
    if (v < leftMin) leftMin = v;
  }

  // Right scan
  let rightMin = peakVal;
  for (let i = peakIndex + 1; i < values.length; i++) {
    const v = values[i];
    if (v == null) continue;
    if (v > peakVal) break;
    if (v < rightMin) rightMin = v;
  }

  const saddle = Math.max(leftMin, rightMin);
  const prominence = (peakVal - saddle) / range;
  return Math.max(0, Math.min(1, prominence));
}

/**
 * Computes topographic prominence for a local trough (inverted peak).
 */
function computeTroughProminence(
  values: readonly (number | null)[],
  troughIndex: number,
  range: number
): number {
  if (range <= 0) return 0;
  const troughVal = values[troughIndex]!;

  // Left scan
  let leftMax = troughVal;
  for (let i = troughIndex - 1; i >= 0; i--) {
    const v = values[i];
    if (v == null) continue;
    if (v < troughVal) break;
    if (v > leftMax) leftMax = v;
  }

  // Right scan
  let rightMax = troughVal;
  for (let i = troughIndex + 1; i < values.length; i++) {
    const v = values[i];
    if (v == null) continue;
    if (v < troughVal) break;
    if (v > rightMax) rightMax = v;
  }

  const saddle = Math.min(leftMax, rightMax);
  const prominence = (saddle - troughVal) / range;
  return Math.max(0, Math.min(1, prominence));
}

/**
 * Maps each landmark type to its normative earcon per AG-SDS-003 §3.5.
 */
function getEarconForLandmark(type: LandmarkType): import('../model/types').EarconId {
  switch (type) {
    case 'global-max':
      return 'bell-flourish';
    case 'global-min':
      return 'bass-drop';
    case 'local-max':
      return 'single-bell-ping';
    case 'local-min':
      return 'single-low-thud';
    case 'inflection':
      return 'double-tick';
    case 'zero-cross':
      return 'noise-tick';
    case 'outlier':
      return 'detuned-shimmer';
    case 'gap':
      return 'noise-hiss';
  }
}

/**
 * Detects salient landmarks in a series per AG-SDS-003 §4.3:
 * - Global max/min
 * - Local extrema filtered by topographic prominence > 5%
 * - Inflection points (smoothed second difference sign change)
 * - Zero/baseline crossings
 * - Statistical outliers (Tukey 1.5 * IQR)
 * - Data gaps (null values)
 *
 * Capped at ~12 highest-prominence events, sorted in chronological X order.
 */
export function detectLandmarks(
  series: Series,
  stats?: SeriesStats,
  maxLandmarks: number = MAX_LANDMARKS_DEFAULT
): readonly Landmark[] {
  const points = series.points;
  const n = points.length;
  if (n === 0) return [];

  const seriesStats = stats ?? computeStats(series);
  const range = seriesStats.max - seriesStats.min;
  const values = points.map((p) => p.y);

  // Map of pointIndex -> candidate Landmark
  const candidates = new Map<number, Landmark>();

  function registerCandidate(
    pointIndex: number,
    type: LandmarkType,
    prominence: number
  ) {
    const earconId = getEarconForLandmark(type);
    const existing = candidates.get(pointIndex);

    // If point already has landmark, replace only if new has strictly higher prominence
    if (!existing || prominence > existing.prominence) {
      candidates.set(pointIndex, {
        type,
        seriesId: series.id,
        pointIndex,
        prominence: Math.round(prominence * 1000) / 1000,
        earconId,
      });
    }
  }

  // 1. Data gaps (Null values)
  for (let i = 0; i < n; i++) {
    if (values[i] === null) {
      registerCandidate(i, 'gap', 0.85);
    }
  }

  // 2. Global Max & Global Min
  if (range > 0) {
    let gMaxIndex = -1;
    let gMinIndex = -1;

    for (let i = 0; i < n; i++) {
      const v = values[i];
      if (v == null) continue;
      if (v === seriesStats.max && gMaxIndex === -1) {
        gMaxIndex = i;
      }
      if (v === seriesStats.min && gMinIndex === -1) {
        gMinIndex = i;
      }
    }

    if (gMaxIndex !== -1) {
      registerCandidate(gMaxIndex, 'global-max', 1.0);
    }
    if (gMinIndex !== -1) {
      registerCandidate(gMinIndex, 'global-min', 1.0);
    }
  }

  // 3. Statistical Outliers (Tukey 1.5 * IQR)
  if (seriesStats.iqr > 0) {
    const lowerFence = seriesStats.median - 1.5 * seriesStats.iqr;
    const upperFence = seriesStats.median + 1.5 * seriesStats.iqr;

    for (let i = 0; i < n; i++) {
      const v = values[i];
      if (v == null) continue;
      if (v < lowerFence || v > upperFence) {
        const dist = v > upperFence ? v - upperFence : lowerFence - v;
        const outlierProminence = Math.min(0.95, 0.75 + (dist / (range || 1)) * 0.2);
        registerCandidate(i, 'outlier', outlierProminence);
      }
    }
  }

  // 4. Zero / Baseline Crossings
  for (let i = 1; i < n; i++) {
    const prev = values[i - 1];
    const curr = values[i];
    if (prev != null && curr != null) {
      if ((prev < 0 && curr >= 0) || (prev > 0 && curr <= 0)) {
        registerCandidate(i, 'zero-cross', 0.7);
      }
    }
  }

  // 5. Local Extrema (filtered by prominence > 5%)
  if (range > 0) {
    for (let i = 1; i < n - 1; i++) {
      const prev = values[i - 1];
      const curr = values[i];
      const next = values[i + 1];

      if (prev == null || curr == null || next == null) continue;

      // Local maximum
      if (curr > prev && curr > next) {
        const prom = computePeakProminence(values, i, range);
        if (prom > MIN_PROMINENCE_THRESHOLD) {
          registerCandidate(i, 'local-max', prom);
        }
      }
      // Local minimum
      else if (curr < prev && curr < next) {
        const prom = computeTroughProminence(values, i, range);
        if (prom > MIN_PROMINENCE_THRESHOLD) {
          registerCandidate(i, 'local-min', prom);
        }
      }
    }
  }

  // 6. Inflection points (Smoothed 2nd difference sign change)
  if (n >= 5 && range > 0) {
    // 3-point moving average smoothing
    const smoothed: (number | null)[] = [];
    for (let i = 0; i < n; i++) {
      const p0 = values[i - 1] ?? values[i] ?? null;
      const p1 = values[i] ?? null;
      const p2 = values[i + 1] ?? values[i] ?? null;
      if (p0 !== null && p1 !== null && p2 !== null) {
        smoothed.push((p0 + p1 + p2) / 3);
      } else {
        smoothed.push(null);
      }
    }

    for (let i = 2; i < n - 2; i++) {
      const s0 = smoothed[i - 1];
      const s1 = smoothed[i];
      const s2 = smoothed[i + 1];
      if (s0 == null || s1 == null || s2 == null) continue;

      const d1Left = s1 - s0;
      const d1Right = s2 - s1;
      const d2 = d1Right - d1Left;

      // Check sign change of second difference
      const sPrev = smoothed[i - 2];
      if (sPrev != null) {
        const d2Prev = (s1 - s0) - (s0 - sPrev);
        if ((d2Prev > 0 && d2 < 0) || (d2Prev < 0 && d2 > 0)) {
          const infProminence = 0.5;
          registerCandidate(i, 'inflection', infProminence);
        }
      }
    }
  }

  // Cap at maxLandmarks: sort by prominence descending, take top K
  const allList = Array.from(candidates.values());
  allList.sort((a, b) => b.prominence - a.prominence);

  const capped = allList.slice(0, maxLandmarks);

  // Return sorted by pointIndex ascending (chronological X order per spec §4.3)
  return capped.sort((a, b) => a.pointIndex - b.pointIndex);
}
