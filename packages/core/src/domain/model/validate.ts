/**
 * @module domain/model/validate
 * Schema validation and model construction from untrusted input.
 *
 * This is Process 2.0 from AG-DFD-006:
 * "Schema-validate, coerce, sanitize, decimate."
 *
 * It is the ONLY place where untrusted host data is cleaned.
 * No NaN may exit this module. No unsanitized string may exit.
 *
 * The output is a validated ChartModel that every downstream
 * module can trust without re-checking.
 */

import type {
  ChartModel,
  ChartModelInput,
  ChartType,
  DataPoint,
  Series,
  SeriesInput,
  Axis,
  AxisInput,
  AxisType,
  ScaleMode,
  VoiceId,
} from './types.js';

import {
  sanitizeTitle,
  sanitizeLabel,
  coerceY,
  coerceX,
  findPollutionKey,
  MAX_POINTS,
  MAX_SERIES_CONCURRENT,
} from './sanitize.js';

import { AuraGraphError, ErrorCode } from '../../errors.js';

/**
 * Valid chart types. Used for runtime validation
 * since TypeScript types are erased at runtime.
 */
const VALID_CHART_TYPES = new Set<string>([
  'line', 'bar', 'scatter', 'area', 'stacked-bar', 'stacked-area',
]);

/**
 * Valid axis types.
 */
const VALID_AXIS_TYPES = new Set<string>([
  'category', 'linear', 'time', 'log',
]);

/**
 * Voice IDs assigned to series in order (AG-SDS-003 §3.3).
 * Each series gets a unique timbre. With >6 series,
 * voices wrap but the system forces solo-only mode.
 */
const VOICE_IDS: readonly VoiceId[] = [
  'crystal-bell',
  'hollow-woodblock',
  'acoustic-bass',
  'reed',
  'glass-pad',
  'plucked-string',
];

/**
 * Result of parsing a ChartModelInput.
 * Contains the validated model plus any warnings generated
 * during coercion (e.g., "3 null values coerced from NaN").
 */
export interface ParseResult {
  readonly model: ChartModel;
  readonly warnings: string[];
  /** True if >6 series; forces solo-only mode */
  readonly soloOnly: boolean;
}

/**
 * Parse, validate, and sanitize a ChartModelInput into a trusted ChartModel.
 *
 * This is the security boundary. Everything entering this function is
 * untrusted input from a third-party page. Everything leaving it has been:
 * - Checked for prototype pollution (rejected on detection)
 * - String-sanitized (control chars stripped, length capped)
 * - Y-values coerced to finite number | null (IR-1)
 * - Series validated (non-empty, within limits)
 * - X-values sorted ascending (if needed)
 *
 * @throws {AuraGraphError} AG-E002 for invalid data
 * @throws {AuraGraphError} AG-E003 for data too large
 * @throws {AuraGraphError} AG-E004 for empty series
 */
export function parseChartModel(
  input: unknown,
  locale?: string,
): ParseResult {
  const warnings: string[] = [];

  // ── Step 0: Reject if not an object ──
  if (input === null || input === undefined || typeof input !== 'object') {
    throw new AuraGraphError(
      ErrorCode.INVALID_DATA,
      'Chart data must be a non-null object',
      { recoverable: false },
    );
  }

  // ── Step 1: Prototype pollution check ──
  const pollutionKey = findPollutionKey(input);
  if (pollutionKey !== null) {
    throw new AuraGraphError(
      ErrorCode.INVALID_DATA,
      `Rejected: payload contains dangerous key "${pollutionKey}" (prototype pollution guard)`,
      { recoverable: false, details: { key: pollutionKey } },
    );
  }

  const raw = input as ChartModelInput;

  // ── Step 2: Validate series array exists ──
  if (!Array.isArray(raw.series) || raw.series.length === 0) {
    throw new AuraGraphError(
      ErrorCode.EMPTY_SERIES,
      'At least one series is required',
      { recoverable: false },
    );
  }

  // ── Step 3: Check series count ──
  const soloOnly = raw.series.length > MAX_SERIES_CONCURRENT;
  if (soloOnly) {
    warnings.push(
      `${raw.series.length} series provided (max ${MAX_SERIES_CONCURRENT} for concurrent playback). Forced to solo-only mode.`,
    );
  }

  // ── Step 4: Parse chart type ──
  const chartType = parseChartType(raw.type);

  // ── Step 5: Parse each series ──
  const parsedSeries: Series[] = [];
  for (let i = 0; i < raw.series.length; i++) {
    const seriesInput = raw.series[i];
    if (seriesInput === undefined) {
      continue;
    }
    const series = parseSeries(seriesInput, i, chartType, warnings);
    parsedSeries.push(series);
  }

  if (parsedSeries.length === 0) {
    throw new AuraGraphError(
      ErrorCode.EMPTY_SERIES,
      'All series were empty after validation',
      { recoverable: false },
    );
  }

  // ── Step 6: Parse axes ──
  const xAxis = parseAxis(raw.xAxis, 'X axis');
  const yAxis = parseAxis(raw.yAxis, 'Y axis');

  // ── Step 7: Determine locale ──
  const resolvedLocale = sanitizeLabel(locale ?? raw.xAxis?.label ?? 'en');
  const finalLocale = isValidBCP47(resolvedLocale) ? resolvedLocale : 'en';

  // ── Step 8: Build the trusted model ──
  const model: ChartModel = {
    title: sanitizeTitle(raw.title ?? 'Untitled chart'),
    type: chartType,
    series: parsedSeries,
    xAxis,
    yAxis,
    locale: finalLocale,
  };

  return { model, warnings, soloOnly };
}

/**
 * Parse and validate a single series from untrusted input.
 */
function parseSeries(
  input: SeriesInput,
  seriesIndex: number,
  chartType: ChartType,
  warnings: string[],
): Series {
  // Validate points array
  if (!Array.isArray(input.points) || input.points.length === 0) {
    throw new AuraGraphError(
      ErrorCode.EMPTY_SERIES,
      `Series ${seriesIndex} has no data points`,
      { recoverable: false, details: { seriesIndex } },
    );
  }

  // Check point count limit
  if (input.points.length > MAX_POINTS) {
    throw new AuraGraphError(
      ErrorCode.DATA_TOO_LARGE,
      `Series ${seriesIndex} has ${input.points.length} points (max ${MAX_POINTS}). Consider server-side decimation.`,
      {
        recoverable: false,
        details: {
          seriesIndex,
          pointCount: input.points.length,
          limit: MAX_POINTS,
        },
      },
    );
  }

  // Parse each data point
  let nullCoercionCount = 0;
  const points: DataPoint[] = [];

  for (let i = 0; i < input.points.length; i++) {
    const rawPoint = input.points[i];
    if (rawPoint === undefined || rawPoint === null) {
      continue;
    }

    const x = coerceX(rawPoint.x);
    const y = coerceY(rawPoint.y);

    // Count coercions to null (was non-null but non-finite)
    if (rawPoint.y !== null && rawPoint.y !== undefined && y === null) {
      nullCoercionCount++;
    }

    const xLabel = formatXLabel(x);
    const yLabel = formatYLabel(y, input.unit);

    points.push({
      index: i,
      x,
      y,
      xLabel,
      yLabel,
      isEstimated: false, // set by provenance layer, not here
    });
  }

  if (points.length === 0) {
    throw new AuraGraphError(
      ErrorCode.EMPTY_SERIES,
      `Series ${seriesIndex} has no valid data points after filtering`,
      { recoverable: false, details: { seriesIndex } },
    );
  }

  if (nullCoercionCount > 0) {
    warnings.push(
      `Series ${seriesIndex}: ${nullCoercionCount} non-finite y-value(s) coerced to null (NaN/Infinity)`,
    );
  }

  // Sort by x if numeric and unsorted (AG-DFD-006 §6)
  const sorted = sortPointsByX(points, chartType, seriesIndex, warnings);

  // Re-index after sorting
  const reindexed = sorted.map((p, idx) => ({ ...p, index: idx }));

  // Assign voice ID (wraps around for >6 series)
  const voiceId = VOICE_IDS[seriesIndex % VOICE_IDS.length]!;

  // Parse scale mode
  const scale: ScaleMode = input.scale === 'log' ? 'log' : 'linear';

  return {
    id: `series-${seriesIndex}`,
    name: sanitizeLabel(input.name ?? `Series ${seriesIndex + 1}`),
    points: reindexed,
    voiceId,
    unit: input.unit != null ? sanitizeLabel(input.unit) : null,
    scale,
    visible: true,
  };
}

/**
 * Sort data points by x value if they're numeric and unsorted.
 * Records a warning if sorting was needed (AG-DFD-006 §6).
 */
function sortPointsByX(
  points: DataPoint[],
  chartType: ChartType,
  seriesIndex: number,
  warnings: string[],
): DataPoint[] {
  // Only sort numeric x values
  const allNumeric = points.every((p) => typeof p.x === 'number');
  if (!allNumeric) {
    return points;
  }

  // Check if already sorted
  let isSorted = true;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    if (prev !== undefined && curr !== undefined && (prev.x as number) > (curr.x as number)) {
      isSorted = false;
      break;
    }
  }

  if (isSorted) {
    // Check for duplicate x values (warn for line, ok for scatter)
    if (chartType !== 'scatter') {
      const xSet = new Set(points.map((p) => p.x as number));
      if (xSet.size < points.length) {
        warnings.push(
          `Series ${seriesIndex}: duplicate x values detected in a ${chartType} chart`,
        );
      }
    }
    return points;
  }

  warnings.push(
    `Series ${seriesIndex}: x values were unsorted — sorted ascending`,
  );

  return [...points].sort((a, b) => (a.x as number) - (b.x as number));
}

/**
 * Parse chart type with fallback.
 */
function parseChartType(input: unknown): ChartType {
  if (typeof input === 'string' && VALID_CHART_TYPES.has(input)) {
    return input as ChartType;
  }
  return 'line'; // safe default
}

/**
 * Parse an axis from input, with safe defaults.
 */
function parseAxis(input: AxisInput | undefined, fallbackLabel: string): Axis {
  if (input === undefined || input === null) {
    return {
      label: fallbackLabel,
      type: 'category',
    };
  }

  const axisType: AxisType =
    typeof input.type === 'string' && VALID_AXIS_TYPES.has(input.type)
      ? (input.type as AxisType)
      : 'category';

  return {
    label: sanitizeLabel(input.label ?? fallbackLabel),
    unit: input.unit != null ? sanitizeLabel(input.unit) : null,
    type: axisType,
    granularity: input.granularity != null ? sanitizeLabel(input.granularity) : null,
  };
}

/**
 * Format an x value as a human-readable label.
 * Uses Intl when available for dates and numbers.
 */
function formatXLabel(x: number | string | Date): string {
  if (x instanceof Date) {
    try {
      return x.toLocaleDateString();
    } catch {
      return String(x);
    }
  }
  return sanitizeLabel(String(x));
}

/**
 * Format a y value as a human-readable label.
 */
function formatYLabel(y: number | null, unit?: string): string {
  if (y === null) {
    return 'No data';
  }
  const formatted = Number.isInteger(y) ? String(y) : y.toFixed(2);
  if (unit != null) {
    return `${formatted} ${sanitizeLabel(unit)}`;
  }
  return formatted;
}

/**
 * Minimal BCP-47 locale validation.
 * We don't need full parsing — just enough to reject garbage.
 */
function isValidBCP47(locale: string): boolean {
  return /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(locale);
}
