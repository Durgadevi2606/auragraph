/**
 * @module domain/analysis/stats
 * Series statistics calculation per AG-DFD-006 §4 and AG-API-009 §5.1.
 * Pure functions — zero browser dependencies.
 */

import type { Series, SeriesStats, TrendDirection } from '../model/types';

/**
 * Computes an interpolated percentile from an already-sorted array of numbers.
 * @param sorted Ascending sorted numbers
 * @param p Percentile in [0, 1]
 */
function computePercentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0]!;

  const index = p * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;

  const lowerVal = sorted[lower]!;
  const upperVal = sorted[upper]!;

  return lowerVal + weight * (upperVal - lowerVal);
}

/**
 * Computes descriptive statistics and trend classification for a series.
 *
 * @param series The Series domain model object
 * @returns SeriesStats containing min, max, mean, median, stdDev, iqr, trend, volatility, nullCount
 */
export function computeStats(series: Series): SeriesStats {
  const points = series.points;
  const validValues: number[] = [];
  const validIndices: number[] = [];
  let nullCount = 0;

  for (let i = 0; i < points.length; i++) {
    const pt = points[i]!;
    if (pt.y === null || !Number.isFinite(pt.y)) {
      nullCount++;
    } else {
      validValues.push(pt.y);
      validIndices.push(i);
    }
  }

  const n = validValues.length;

  if (n === 0) {
    return {
      min: 0,
      max: 0,
      mean: 0,
      median: 0,
      stdDev: 0,
      iqr: 0,
      trend: 'flat',
      volatility: 0,
      nullCount,
    };
  }

  if (n === 1) {
    const val = validValues[0]!;
    return {
      min: val,
      max: val,
      mean: val,
      median: val,
      stdDev: 0,
      iqr: 0,
      trend: 'flat',
      volatility: 0,
      nullCount,
    };
  }

  // Min, max, sum
  let sum = 0;
  let min = validValues[0]!;
  let max = validValues[0]!;

  for (let i = 0; i < n; i++) {
    const v = validValues[i]!;
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }

  const mean = sum / n;

  // Sample variance & stdDev
  let sumSqDiff = 0;
  for (let i = 0; i < n; i++) {
    const diff = validValues[i]! - mean;
    sumSqDiff += diff * diff;
  }
  const variance = sumSqDiff / (n - 1);
  const stdDev = Math.sqrt(variance);

  // Sorted values for median and quartiles
  const sorted = [...validValues].sort((a, b) => a - b);
  const median = computePercentile(sorted, 0.5);
  const q1 = computePercentile(sorted, 0.25);
  const q3 = computePercentile(sorted, 0.75);
  const iqr = Math.max(0, q3 - q1);

  const range = max - min;

  // Linear regression of valid values over point indices
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    const x = validIndices[i]!;
    const y = validValues[i]!;
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumXX += x * x;
  }

  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;

  // Volatility: average normalized point-to-point change
  let totalDelta = 0;
  for (let i = 1; i < n; i++) {
    totalDelta += Math.abs(validValues[i]! - validValues[i - 1]!);
  }
  const avgDelta = totalDelta / (n - 1);
  const rawVolatility = range > 0 ? (avgDelta * (n - 1)) / (range * Math.max(1, Math.sqrt(n))) : 0;
  const volatility = Math.round(Math.max(0, Math.min(1, rawVolatility)) * 100) / 100;

  // Trend determination
  let trend: TrendDirection = 'flat';
  if (range > 0) {
    const totalExpectedChange = slope * (points.length - 1);
    const normalizedSlope = totalExpectedChange / range;

    if (volatility > 0.5 && Math.abs(normalizedSlope) < 0.6) {
      trend = 'volatile';
    } else if (normalizedSlope > 0.15) {
      trend = 'rising';
    } else if (normalizedSlope < -0.15) {
      trend = 'falling';
    } else {
      trend = 'flat';
    }
  }

  return {
    min: Math.round(min * 10000) / 10000,
    max: Math.round(max * 10000) / 10000,
    mean: Math.round(mean * 10000) / 10000,
    median: Math.round(median * 10000) / 10000,
    stdDev: Math.round(stdDev * 10000) / 10000,
    iqr: Math.round(iqr * 10000) / 10000,
    trend,
    volatility,
    nullCount,
  };
}
