/**
 * @module domain/analysis/lttb
 * Largest-Triangle-Three-Buckets (LTTB) downsampling algorithm
 * with forced landmark preservation per AG-REV-001 §C-4 and AG-QA-012 §3.2.
 * Pure functions — zero browser dependencies.
 */

import type { DataPoint } from '../model/types';

/**
 * Calculates triangle area formed by three 2D points (x1, y1), (x2, y2), (x3, y3).
 */
function triangleArea(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number
): number {
  return (
    Math.abs(
      (x1 - x3) * (y2 - y1) - (x1 - x2) * (y3 - y1)
    ) * 0.5
  );
}

/**
 * Downsamples data points using the Largest-Triangle-Three-Buckets (LTTB) algorithm,
 * while strictly guaranteeing that all specified landmark indices survive (AG-QA-012 §3.2).
 *
 * Invariant:
 * ∀ dataset, ∀ decimation ⟹ every landmark index survives
 *
 * @param points Original array of DataPoints
 * @param threshold Desired maximum number of points (must be >= 3)
 * @param forcedIndices Optional set of point indices that MUST be preserved (e.g. landmarks)
 */
export function lttb(
  points: readonly DataPoint[],
  threshold: number,
  forcedIndices?: ReadonlySet<number>
): readonly DataPoint[] {
  const n = points.length;

  // Nothing to decimate if already within threshold
  if (n <= threshold || threshold <= 2) {
    return points;
  }

  const selectedIndices = new Set<number>();

  // Always keep the very first point
  selectedIndices.add(0);

  // Number of middle buckets to create
  const bucketCount = threshold - 2;
  const bucketSize = (n - 2) / bucketCount;

  let prevSelectedIndex = 0;

  for (let i = 0; i < bucketCount; i++) {
    // Current bucket range
    const bucketStart = Math.floor((i + 0) * bucketSize) + 1;
    const bucketEnd = Math.min(n - 1, Math.floor((i + 1) * bucketSize) + 1);

    // Next bucket range for calculating center of mass
    const nextStart = Math.floor((i + 1) * bucketSize) + 1;
    const nextEnd = Math.min(n - 1, Math.floor((i + 2) * bucketSize) + 1);

    // Calculate average point of next bucket
    let avgX = 0;
    let avgY = 0;
    let nextCount = 0;

    for (let j = nextStart; j < nextEnd; j++) {
      const pt = points[j];
      if (pt) {
        avgX += j;
        avgY += pt.y ?? 0;
        nextCount++;
      }
    }

    if (nextCount > 0) {
      avgX /= nextCount;
      avgY /= nextCount;
    } else {
      const last = points[n - 1]!;
      avgX = n - 1;
      avgY = last.y ?? 0;
    }

    // Point A (previously selected point)
    const ptA = points[prevSelectedIndex]!;
    const ax = prevSelectedIndex;
    const ay = ptA.y ?? 0;

    // Find point B in current bucket that maximizes triangle area (A, B, C)
    let maxArea = -1;
    let bestIndex = bucketStart;

    for (let j = bucketStart; j < bucketEnd; j++) {
      const ptB = points[j]!;
      const bx = j;
      const by = ptB.y ?? 0;

      const area = triangleArea(ax, ay, bx, by, avgX, avgY);
      if (area > maxArea) {
        maxArea = area;
        bestIndex = j;
      }
    }

    selectedIndices.add(bestIndex);
    prevSelectedIndex = bestIndex;
  }

  // Always keep the very last point
  selectedIndices.add(n - 1);

  // Mandatory forced landmark reinsertion (AG-REV-001 §C-4)
  if (forcedIndices) {
    for (const idx of forcedIndices) {
      if (idx >= 0 && idx < n) {
        selectedIndices.add(idx);
      }
    }
  }

  // Return points in original chronological order
  const sortedIndices = Array.from(selectedIndices).sort((a, b) => a - b);
  return sortedIndices.map((idx) => points[idx]!);
}
