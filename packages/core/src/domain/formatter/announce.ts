/**
 * @module domain/formatter/announce
 * Speech announcement formatting following the X-First protocol per AG-SDS-003 §4.1, §4.3, §4.4.
 * Pure functions — uses standard Intl APIs available in Node and modern browsers.
 */

import type {
  ChartModel,
  DataPoint,
  Landmark,
  LandmarkType,
  Provenance,
  Series,
  SeriesStats,
  Verbosity,
} from '../model/types';

export interface FormatPointOptions {
  readonly seriesName?: string | undefined;
  readonly unit?: string | null | undefined;
  readonly landmark?: Landmark | null | undefined;
  readonly totalPoints?: number | undefined;
  readonly pointIndex?: number | undefined;
  readonly verbosity?: Verbosity | undefined;
  readonly locale?: string | undefined;
}

export const LANDMARK_NAMES: Record<LandmarkType, string> = {
  'global-max': 'peak',
  'global-min': 'trough',
  'local-max': 'local peak',
  'local-min': 'local trough',
  inflection: 'turning point',
  'zero-cross': 'baseline crossing',
  outlier: 'outlier',
  gap: 'missing data',
};

/**
 * Formats a point announcement following the X-First protocol (FR-SPCH-04).
 * The abscissa is announced before the ordinate: index before payload, always.
 *
 * Spec (AG-SDS-003 §4.4):
 * terse:   "{y}"                                  -> "88.1"
 * normal:  "{x}, {y} {unit}[, {landmark}]"        -> "March, 88.1 million, peak"
 * verbose: "{series}, {x}, {y} {unit}[, {landmark}], point {i} of {n}"
 */
export function formatPointAnnouncement(point: DataPoint, options?: FormatPointOptions): string {
  const verbosity = options?.verbosity ?? 'normal';
  const yStr = point.y !== null ? (point.yLabel ?? String(point.y)) : 'no data';
  const unitStr = options?.unit ? ` ${options.unit}` : '';
  const landmarkStr = options?.landmark ? `, ${LANDMARK_NAMES[options.landmark.type]}` : '';

  if (verbosity === 'terse') {
    return yStr;
  }

  const xStr = point.xLabel ?? String(point.x);

  if (verbosity === 'normal') {
    return `${xStr}, ${yStr}${unitStr}${landmarkStr}`;
  }

  // Verbose
  const seriesStr = options?.seriesName ? `${options.seriesName}, ` : '';
  const total = options?.totalPoints ?? 0;
  const idx = (options?.pointIndex ?? point.index ?? 0) + 1;
  const countStr = total > 0 ? `, point ${idx} of ${total}` : '';

  return `${seriesStr}${xStr}, ${yStr}${unitStr}${landmarkStr}${countStr}`;
}

/**
 * Formats a detailed Tier 3 point announcement with full context.
 * Includes: X value, Y value, landmark status, position %, change from previous point.
 */
export interface FormatDetailedPointOptions {
  readonly seriesName: string;
  readonly unit?: string | null;
  readonly landmark?: Landmark | null;
  readonly totalPoints: number;
  readonly pointIndex: number;
  readonly previousPoint?: DataPoint | null;
  readonly stats?: SeriesStats | null;
}

export function formatDetailedPoint(point: DataPoint, options: FormatDetailedPointOptions): string {
  const xStr = point.xLabel ?? String(point.x);
  const yStr = point.y !== null ? (point.yLabel ?? String(point.y)) : 'no data';
  const unitStr = options.unit ? ` ${options.unit}` : '';
  const idx = options.pointIndex + 1;
  const total = options.totalPoints;
  const pct = Math.round((options.pointIndex / Math.max(1, total - 1)) * 100);

  const parts: string[] = [];

  // 1. X-value first (anchor)
  parts.push(xStr);

  // 2. Y-value with unit
  parts.push(`${yStr}${unitStr}`);

  // 3. Landmark status
  if (options.landmark) {
    parts.push(LANDMARK_NAMES[options.landmark.type]);
  }

  // 4. Position context
  parts.push(`Point ${idx} of ${total}, ${pct}% through the data`);

  // 5. Change from previous point
  if (options.previousPoint && options.previousPoint.y !== null && point.y !== null) {
    const prevY = options.previousPoint.y;
    const currY = point.y;
    const diff = currY - prevY;
    const absDiff = Math.abs(diff);
    const pctChange = prevY !== 0 ? Math.round((diff / Math.abs(prevY)) * 100) : 0;

    if (absDiff > 0.001) {
      const direction = diff > 0 ? 'Up' : 'Down';
      parts.push(`${direction} ${absDiff.toFixed(1)}${unitStr} from previous${pctChange !== 0 ? ` (${Math.abs(pctChange)}%)` : ''}`);
    } else {
      parts.push('Unchanged from previous');
    }
  }

  // 6. Extreme context
  if (options.stats && point.y !== null) {
    if (point.y === options.stats.max) {
      parts.push('This is the highest value in the dataset');
    } else if (point.y === options.stats.min) {
      parts.push('This is the lowest value in the dataset');
    }
  }

  return parts.join('. ') + '.';
}

/**
 * Formats a chart type identifier into clear spoken speech (e.g. "bar graph", "pie chart").
 */
export function formatChartTypeName(type?: string): string {
  const t = (type || '').toLowerCase();
  switch (t) {
    case 'bar':
      return 'bar graph';
    case 'stacked-bar':
      return 'stacked bar graph';
    case 'pie':
      return 'pie chart';
    case 'donut':
    case 'doughnut':
      return 'donut chart';
    case 'line':
      return 'line graph';
    case 'scatter':
      return 'scatter plot';
    case 'area':
      return 'area chart';
    case 'stacked-area':
      return 'stacked area chart';
    default:
      return t ? `${t} graph` : 'graph';
  }
}

/**
 * Prepends the appropriate English indefinite article ("a" or "an").
 */
export function withArticle(phrase: string): string {
  if (!phrase) return '';
  const firstLetter = phrase.trim().charAt(0).toLowerCase();
  const article = ['a', 'e', 'i', 'o', 'u'].includes(firstLetter) ? 'an' : 'a';
  return `${article} ${phrase}`;
}

/**
 * Formats a Tier 2 shape + landmark digest speech announcement.
 * Explicitly specifies the chart type and title before describing the shape.
 */
export function formatShapeDigest(
  series: Series,
  shapeSynopsis: string,
  landmarks: readonly Landmark[],
  chartType?: string,
  chartTitle?: string,
): string {
  const parts: string[] = [];

  if (chartType) {
    const typePhrase = withArticle(formatChartTypeName(chartType));
    const titlePhrase = chartTitle ? ` titled ${chartTitle}` : '';
    parts.push(`This is ${typePhrase}${titlePhrase}.`);
  }

  parts.push(shapeSynopsis);

  if (landmarks.length > 0) {
    parts.push(`There are ${landmarks.length} notable points:`);
    for (const lm of landmarks) {
      const pt = series.points[lm.pointIndex];
      if (pt) {
        const tag = formatLandmarkTag(lm, pt, series.unit);
        parts.push(tag);
      }
    }
  } else {
    parts.push('No significant landmarks detected in this series.');
  }

  return parts.join(' ');
}

/**
 * Formats the Tier 0 Context Preamble per AG-SDS-003 §4.1.
 *
 * Template:
 * "{chart type} chart. {n_series} series: {names}. X axis: {x_label}, {x_min} to {x_max}, {n} points{, granularity}.
 *  Y axis: {y_label}, {y_min} to {y_max} {unit}. {gap_clause}{provenance_clause}
 *  Press Space for overview, S for shape digest, D for details, arrows to explore."
 */
export function formatPreamble(
  model: ChartModel,
  options?: { provenance?: Provenance; verbosity?: Verbosity },
): string {
  const chartType = model.type;
  const nSeries = model.series.length;
  const seriesNames = model.series.map((s) => s.name).join(', ');

  const firstSeries = model.series[0];
  const points = firstSeries?.points ?? [];
  const nPoints = points.length;

  const firstPt = points[0];
  const lastPt = points[points.length - 1];
  const xMinStr = firstPt ? (firstPt.xLabel ?? String(firstPt.x)) : '';
  const xMaxStr = lastPt ? (lastPt.xLabel ?? String(lastPt.x)) : '';

  const xLabel = model.xAxis.label || 'X';
  const yLabel = model.yAxis.label || 'Y';
  const yUnit = model.yAxis.unit ? ` ${model.yAxis.unit}` : '';

  // Calculate Y min and max across all series
  let yMin = Infinity;
  let yMax = -Infinity;
  let totalGaps = 0;

  for (const s of model.series) {
    for (const p of s.points) {
      if (p.y === null) {
        totalGaps++;
      } else {
        if (p.y < yMin) yMin = p.y;
        if (p.y > yMax) yMax = p.y;
      }
    }
  }

  const yRangeStr =
    Number.isFinite(yMin) && Number.isFinite(yMax) ? `${yMin} to ${yMax}` : 'no data';

  const granStr = model.xAxis.granularity ? `, ${model.xAxis.granularity}` : '';

  const gapClause = totalGaps > 0 ? `${totalGaps} missing value${totalGaps > 1 ? 's' : ''}. ` : '';

  // Provenance clause (AG-REV-001 §S-3, AG-SDS-003 §4.1)
  let provClause = '';
  if (options?.provenance) {
    const conf = options.provenance.confidence;
    if (conf >= 0.9) {
      provClause = 'Data read directly from chart source. ';
    } else if (conf >= 0.55) {
      provClause = 'Data estimated from chart layout; values are approximate. ';
    } else {
      provClause = 'Data estimated from an image; values may be inaccurate. ';
    }
  }

  return (
    `${capitalize(chartType)} chart. ${nSeries} series: ${seriesNames}. ` +
    `X axis: ${xLabel}, ${xMinStr} to ${xMaxStr}, ${nPoints} points${granStr}. ` +
    `Y axis: ${yLabel}, ${yRangeStr}${yUnit}. ${gapClause}${provClause}` +
    `Press Space for overview, S for shape digest, D for details, arrows to explore.`
  );
}

/**
 * Formats a short speech tag for a Tier 2 landmark digest event.
 * e.g. "Peak, March, 88.1 million"
 */
export function formatLandmarkTag(
  landmark: Landmark,
  point: DataPoint,
  unit?: string | null,
): string {
  const name = capitalize(LANDMARK_NAMES[landmark.type]);
  const x = point.xLabel;
  const y = point.y !== null ? `${point.yLabel}${unit ? ` ${unit}` : ''}` : 'no data';
  return `${name}, ${x}, ${y}`;
}

function capitalize(s: string): string {
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

