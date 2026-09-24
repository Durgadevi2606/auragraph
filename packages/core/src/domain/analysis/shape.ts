/**
 * @module domain/analysis/shape
 * Curve shape analysis engine for Tier 2 Shape & Landmark Digest.
 * Classifies curve geometry and generates natural-language descriptions.
 * PURE — no browser globals.
 */

import type { Series, SeriesStats, Landmark } from '../model/types';

export interface ShapeDescriptor {
  /** Overall shape classification */
  readonly shape: CurveShape;
  /** Human-readable summary of the curve */
  readonly synopsis: string;
  /** Trend description */
  readonly trendDescription: string;
  /** Volatility description */
  readonly volatilityDescription: string;
  /** Peak summary */
  readonly peakSummary: string;
  /** Trough summary */
  readonly troughSummary: string;
  /** Overall change from first to last point */
  readonly overallChange: string;
  /** Number of segments where direction changes */
  readonly directionChanges: number;
}

export type CurveShape =
  | 'rising'
  | 'falling'
  | 'bell-curve'
  | 'u-shape'
  | 'plateau'
  | 'spike'
  | 'volatile'
  | 'flat'
  | 'step-up'
  | 'step-down';

/**
 * Analyzes the shape of a data series and produces a human-readable descriptor.
 */
export function analyzeShape(
  series: Series,
  stats: SeriesStats,
  landmarks: readonly Landmark[],
): ShapeDescriptor {
  const points = series.points;
  const validPoints = points.filter((p) => p.y !== null && Number.isFinite(p.y));

  if (validPoints.length < 2) {
    return {
      shape: 'flat',
      synopsis: `This chart has insufficient data to determine a shape.`,
      trendDescription: 'No trend data available.',
      volatilityDescription: 'No volatility data.',
      peakSummary: 'No peaks detected.',
      troughSummary: 'No troughs detected.',
      overallChange: 'No change data.',
      directionChanges: 0,
    };
  }

  const values = validPoints.map((p) => p.y as number);
  const n = values.length;
  const firstVal = values[0]!;
  const lastVal = values[n - 1]!;
  const range = stats.max - stats.min;

  // 1. Calculate overall percentage change
  const percentChange = firstVal !== 0
    ? Math.round(((lastVal - firstVal) / Math.abs(firstVal)) * 100)
    : lastVal > 0 ? 100 : lastVal < 0 ? -100 : 0;

  // 2. Count direction changes (inflection-like segments)
  let directionChanges = 0;
  let prevDirection: 'up' | 'down' | null = null;
  for (let i = 1; i < n; i++) {
    const diff = values[i]! - values[i - 1]!;
    const deadzone = range * 0.02;
    if (Math.abs(diff) > deadzone) {
      const dir = diff > 0 ? 'up' as const : 'down' as const;
      if (prevDirection !== null && dir !== prevDirection) {
        directionChanges++;
      }
      prevDirection = dir;
    }
  }

  // 3. Find peak and trough positions
  const peakLandmarks = landmarks.filter((l) => l.type === 'global-max' || l.type === 'local-max');
  const troughLandmarks = landmarks.filter((l) => l.type === 'global-min' || l.type === 'local-min');

  const maxIdx = values.indexOf(stats.max);
  const minIdx = values.indexOf(stats.min);

  // 4. Classify shape
  const shape = classifyShape(values, stats, maxIdx, minIdx, directionChanges, percentChange);

  // 5. Build natural-language descriptions
  const trendDescription = buildTrendDescription(stats.trend, percentChange, firstVal, lastVal);
  const volatilityDescription = buildVolatilityDescription(stats.volatility);
  const peakSummary = buildPeakSummary(series, stats, peakLandmarks, validPoints);
  const troughSummary = buildTroughSummary(series, stats, troughLandmarks, validPoints);

  const overallChange = percentChange >= 0
    ? `The data increases by ${Math.abs(percentChange)}% overall, from ${firstVal} to ${lastVal}.`
    : `The data decreases by ${Math.abs(percentChange)}% overall, from ${firstVal} to ${lastVal}.`;

  const synopsis = buildSynopsis(
    shape, series.name, trendDescription, peakSummary, troughSummary,
    overallChange, volatilityDescription, n,
  );

  return {
    shape,
    synopsis,
    trendDescription,
    volatilityDescription,
    peakSummary,
    troughSummary,
    overallChange,
    directionChanges,
  };
}

function classifyShape(
  values: number[],
  stats: SeriesStats,
  maxIdx: number,
  minIdx: number,
  directionChanges: number,
  percentChange: number,
): CurveShape {
  const n = values.length;
  const relMaxPos = maxIdx / (n - 1); // 0 = start, 1 = end
  const relMinPos = minIdx / (n - 1);

  // Volatile: many direction changes relative to data length
  if (stats.volatility > 0.6 || directionChanges > n * 0.4) {
    return 'volatile';
  }

  // Flat: very small range relative to mean
  if (stats.max === stats.min || (stats.mean !== 0 && Math.abs(stats.max - stats.min) / Math.abs(stats.mean) < 0.05)) {
    return 'flat';
  }

  // Bell curve: peak in the middle third, values lower at both ends
  if (relMaxPos > 0.2 && relMaxPos < 0.8 && directionChanges <= 2) {
    const startVal = values[0]!;
    const endVal = values[n - 1]!;
    if (startVal < stats.max * 0.7 && endVal < stats.max * 0.7) {
      return 'bell-curve';
    }
  }

  // U-shape: trough in the middle third, values higher at both ends
  if (relMinPos > 0.2 && relMinPos < 0.8 && directionChanges <= 2) {
    const startVal = values[0]!;
    const endVal = values[n - 1]!;
    if (startVal > stats.min + (stats.max - stats.min) * 0.3 &&
        endVal > stats.min + (stats.max - stats.min) * 0.3) {
      return 'u-shape';
    }
  }

  // Spike: single sharp peak with rapid return
  if (directionChanges === 1 && relMaxPos > 0.3 && relMaxPos < 0.7) {
    return 'spike';
  }

  // Rising: consistent upward trend
  if (percentChange > 15 && directionChanges <= 1) {
    return 'rising';
  }

  // Falling: consistent downward trend
  if (percentChange < -15 && directionChanges <= 1) {
    return 'falling';
  }

  // Step-up: mostly flat then jumps
  if (percentChange > 20 && directionChanges <= 2) {
    return 'step-up';
  }

  // Step-down: mostly flat then drops
  if (percentChange < -20 && directionChanges <= 2) {
    return 'step-down';
  }

  // Plateau: flat in the middle with ramps
  if (directionChanges <= 2 && Math.abs(percentChange) < 10) {
    return 'plateau';
  }

  // Default based on overall direction
  if (percentChange > 10) return 'rising';
  if (percentChange < -10) return 'falling';
  return 'flat';
}

function buildTrendDescription(
  trend: string,
  percentChange: number,
  firstVal: number,
  lastVal: number,
): string {
  const magnitude = Math.abs(percentChange);
  const strength = magnitude > 50 ? 'strong' : magnitude > 20 ? 'moderate' : 'gradual';

  switch (trend) {
    case 'rising':
      return `The chart shows a ${strength} rising trend, increasing ${magnitude}% from ${firstVal} to ${lastVal}.`;
    case 'falling':
      return `The chart shows a ${strength} falling trend, decreasing ${magnitude}% from ${firstVal} to ${lastVal}.`;
    case 'volatile':
      return `The chart is volatile with frequent fluctuations. The net change is ${percentChange > 0 ? 'up' : 'down'} ${magnitude}%.`;
    case 'flat':
    default:
      return `The chart is relatively flat with minimal change. The net change is ${magnitude}%.`;
  }
}

function buildVolatilityDescription(volatility: number): string {
  if (volatility > 0.6) return 'The data is highly volatile with erratic movements.';
  if (volatility > 0.3) return 'The data shows moderate variability.';
  return 'The data is relatively stable and smooth.';
}

function buildPeakSummary(
  series: Series,
  stats: SeriesStats,
  peakLandmarks: readonly Landmark[],
  validPoints: readonly { y: number | null; xLabel: string }[],
): string {
  if (peakLandmarks.length === 0) {
    // Find global max manually
    const maxPt = validPoints.find((p) => p.y === stats.max);
    if (maxPt) {
      return `The highest value is ${stats.max} at ${maxPt.xLabel}.`;
    }
    return `The highest value is ${stats.max}.`;
  }

  const globalPeaks = peakLandmarks.filter((l) => l.type === 'global-max');
  const localPeaks = peakLandmarks.filter((l) => l.type === 'local-max');

  const parts: string[] = [];
  if (globalPeaks.length > 0) {
    const gp = globalPeaks[0]!;
    const pt = series.points[gp.pointIndex];
    if (pt) {
      parts.push(`The highest peak is ${pt.yLabel}${series.unit ? ' ' + series.unit : ''} at ${pt.xLabel}`);
    }
  }
  if (localPeaks.length > 0) {
    parts.push(`${localPeaks.length} local peak${localPeaks.length > 1 ? 's' : ''}`);
  }

  return parts.join('. ') + '.';
}

function buildTroughSummary(
  series: Series,
  stats: SeriesStats,
  troughLandmarks: readonly Landmark[],
  validPoints: readonly { y: number | null; xLabel: string }[],
): string {
  if (troughLandmarks.length === 0) {
    const minPt = validPoints.find((p) => p.y === stats.min);
    if (minPt) {
      return `The lowest value is ${stats.min} at ${minPt.xLabel}.`;
    }
    return `The lowest value is ${stats.min}.`;
  }

  const globalTroughs = troughLandmarks.filter((l) => l.type === 'global-min');
  const localTroughs = troughLandmarks.filter((l) => l.type === 'local-min');

  const parts: string[] = [];
  if (globalTroughs.length > 0) {
    const gt = globalTroughs[0]!;
    const pt = series.points[gt.pointIndex];
    if (pt) {
      parts.push(`The lowest point is ${pt.yLabel}${series.unit ? ' ' + series.unit : ''} at ${pt.xLabel}`);
    }
  }
  if (localTroughs.length > 0) {
    parts.push(`${localTroughs.length} local trough${localTroughs.length > 1 ? 's' : ''}`);
  }

  return parts.join('. ') + '.';
}

function buildSynopsis(
  shape: CurveShape,
  seriesName: string,
  trendDesc: string,
  peakSummary: string,
  troughSummary: string,
  overallChange: string,
  volatilityDesc: string,
  pointCount: number,
): string {
  const shapeNames: Record<CurveShape, string> = {
    'rising': 'an upward trend',
    'falling': 'a downward trend',
    'bell-curve': 'a bell curve shape, rising then falling',
    'u-shape': 'a U-shape, falling then rising',
    'plateau': 'a plateau with relatively stable values',
    'spike': 'a sharp spike in the middle',
    'volatile': 'volatile, with frequent ups and downs',
    'flat': 'relatively flat with little variation',
    'step-up': 'a step-up pattern',
    'step-down': 'a step-down pattern',
  };

  const shapeName = shapeNames[shape] || 'a complex pattern';

  return (
    `${seriesName} shows ${shapeName} across ${pointCount} data points. ` +
    `${trendDesc} ` +
    `${peakSummary} ${troughSummary} ` +
    `${overallChange} ` +
    `${volatilityDesc}`
  );
}
