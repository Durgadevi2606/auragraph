/**
 * @module domain/model/types
 * Core domain types for AuraGraph.
 * These are the data contracts every module codes against.
 * Defined per AG-DFD-006 §4 (ERD).
 *
 * CRITICAL RULE (IR-1): `y` is `number | null`.
 * `null` is a REAL data gap and must NEVER be coerced to zero.
 * NaN, Infinity, -Infinity, and non-numeric types are rejected
 * or converted to null at the validation layer.
 * No other value may exist because a NaN reaching
 * AudioParam.setValueAtTime() throws or silently mutes.
 */

// ── Chart types ──

export type ChartType =
  | 'line'
  | 'bar'
  | 'scatter'
  | 'area'
  | 'stacked-bar'
  | 'stacked-area'
  | 'pie'
  | 'donut';

export type AxisType = 'category' | 'linear' | 'time' | 'log';

export type ScaleMode = 'linear' | 'log';

// ── Voice / Timbre (AG-SDS-003 §3.3–3.4) ──

export type VoiceId =
  'crystal-bell' | 'hollow-woodblock' | 'acoustic-bass' | 'reed' | 'glass-pad' | 'plucked-string';

// ── Scale types (AG-SDS-003 §3.2) ──

export type ScaleType = 'pentatonic' | 'diatonic' | 'chromatic';

// ── Landmark types (AG-SDS-003 §3.5) ──

export type LandmarkType =
  | 'global-max'
  | 'global-min'
  | 'local-max'
  | 'local-min'
  | 'inflection'
  | 'zero-cross'
  | 'outlier'
  | 'gap';

// ── Earcon IDs (AG-SDS-003 §3.5) ──

export type EarconId =
  | 'bell-flourish' // global maximum — "reaching the summit"
  | 'bass-drop' // global minimum — "hitting the floor"
  | 'single-bell-ping' // local maximum — smaller summit
  | 'single-low-thud' // local minimum — smaller floor
  | 'double-tick' // inflection point — "turning"
  | 'noise-tick' // zero/baseline crossing — "crossing the line"
  | 'detuned-shimmer' // statistical outlier — "something's off"
  | 'noise-hiss'; // null/missing data — "nothing here"

// ── Provenance (AG-DFD-006 §4, AG-REV-001 §S-3) ──

export type ExtractionTier = 'A' | 'B' | 'C' | 'D' | 'E';

export interface Provenance {
  readonly tier: ExtractionTier;
  readonly adapter: string;
  readonly confidence: number; // 0.0–1.0
  readonly isEstimated: boolean; // derived: confidence < 0.9
  readonly extractedAt: number; // epoch ms
  readonly warnings: readonly string[];
}

// ── Axis ──

export interface Axis {
  readonly label: string; // sanitized
  readonly min?: number | Date;
  readonly max?: number | Date;
  readonly unit?: string | null;
  readonly type: AxisType;
  readonly granularity?: string | null; // day | month | quarter | year
}

// ── Data point ──
// IR-1: y is number | null. null = genuine gap — NEVER coerced to 0.

export interface DataPoint {
  readonly index: number; // PK within series, 0-based, contiguous
  readonly x: number | string | Date; // required; category or continuous
  readonly y: number | null; // null = genuine gap
  readonly xLabel: string; // formatted via Intl, sanitized
  readonly yLabel: string; // formatted via Intl, sanitized
  readonly isEstimated: boolean; // true when provenance tier is D or E
}

// ── Series ──

export interface Series {
  readonly id: string; // PK within model
  readonly name: string; // sanitized, max 100 chars; defaults to "Series n"
  readonly points: readonly DataPoint[];
  readonly voiceId: VoiceId; // assigned timbre — stable for instance lifetime
  readonly unit?: string | null; // e.g. "₹ million"
  readonly scale: ScaleMode;
  readonly visible: boolean; // solo/mute state
}

// ── Chart model (the aggregate) ──

export interface ChartModel {
  readonly title: string; // sanitized, textContent only, max 200 chars
  readonly type: ChartType;
  readonly series: readonly Series[];
  readonly xAxis: Axis;
  readonly yAxis: Axis;
  readonly locale: string; // BCP-47, from nearest lang
}

// ── Input types (what users/adapters provide, before validation) ──

export interface DataPointInput {
  readonly x: unknown;
  readonly y: unknown;
}

export interface SeriesInput {
  readonly name?: string;
  readonly points: readonly DataPointInput[];
  readonly unit?: string;
  readonly scale?: ScaleMode;
}

export interface AxisInput {
  readonly label?: string;
  readonly unit?: string;
  readonly type?: AxisType;
  readonly granularity?: string;
}

export interface ChartModelInput {
  readonly title?: string;
  readonly type?: ChartType;
  readonly series: readonly SeriesInput[];
  readonly xAxis?: AxisInput;
  readonly yAxis?: AxisInput;
}

// ── Landmark ──

export interface Landmark {
  readonly type: LandmarkType;
  readonly seriesId: string;
  readonly pointIndex: number;
  readonly prominence: number; // 0–1; used to cap digest at ~12 events
  readonly earconId: EarconId;
}

// ── Series statistics ──

export type TrendDirection = 'rising' | 'falling' | 'flat' | 'volatile';

export interface SeriesStats {
  readonly min: number;
  readonly max: number;
  readonly mean: number;
  readonly median: number;
  readonly stdDev: number;
  readonly iqr: number;
  readonly trend: TrendDirection;
  readonly volatility: number; // normalized
  readonly nullCount: number;
}

// ── Analysis (computed from model, memoized) ──

export interface Analysis {
  readonly landmarks: readonly Landmark[];
  readonly stats: ReadonlyMap<string, SeriesStats>; // keyed by series id
}

// ── Sonification plan (AG-DFD-006 §4) ──
// Pure, serializable, testable. THIS is what makes sonification unit-testable.

export interface AudioEvent {
  readonly startMs: number; // >= 0, monotonic non-decreasing
  readonly durationMs: number; // > 0
  readonly frequency: number | null; // Hz; null for unpitched (gap/noise earcons)
  readonly voiceId: VoiceId;
  readonly gain: number; // 0–1, post-normalization
  readonly pan: number; // -0.9 … +0.9
  readonly chirpSemitones: number; // -3 … +3
  readonly earconId: EarconId | null; // overlay
  readonly sourcePointIndex: number | null; // traceability back to data (IR-2)
}

export interface SpeechEvent {
  readonly startMs: number;
  readonly text: string;
  readonly priority: 'polite' | 'assertive';
}

export interface SonificationPlan {
  readonly planId: string;
  readonly tier: 0 | 1 | 2 | 3 | 4;
  readonly totalDurationMs: number;
  readonly events: readonly AudioEvent[];
  readonly speech: readonly SpeechEvent[]; // may be empty in SR Mode
}

// ── Tier / Mode types ──

export type Tier = 0 | 1 | 2 | 3 | 4;

export type SpeechMode = 'auto' | 'screen-reader' | 'standalone';

export type Verbosity = 'terse' | 'normal' | 'verbose';

// ── Instance status ──

export type InstanceStatus = 'initializing' | 'ready' | 'playing' | 'paused' | 'error';

// ── Preferences (AG-DFD-006 §7) ──

export type MultiSeriesMode = 'solo' | 'interleaved' | 'concurrent';

export interface AudioPreferences {
  readonly volume: number; // 0..1, default 0.7
  readonly speed: number; // 0.5..3, default 1.0
  readonly scale: ScaleType; // default 'pentatonic'
  readonly referenceDrone: boolean; // default false
  readonly monoSafe: boolean; // default false
  readonly calmMode: boolean; // default false
  readonly multiSeriesMode?: MultiSeriesMode; // default 'solo'
}

export interface SpeechPreferences {
  readonly mode: SpeechMode; // default 'auto'
  readonly verbosity: Verbosity; // default 'normal'
  readonly announceAnchors: boolean; // default true
}

export interface Preferences {
  readonly audio: AudioPreferences;
  readonly speech: SpeechPreferences;
}

export const DEFAULT_PREFERENCES: Preferences = {
  audio: {
    volume: 0.7,
    speed: 1.0,
    scale: 'pentatonic',
    referenceDrone: false,
    monoSafe: false,
    calmMode: false,
    multiSeriesMode: 'solo',
  },
  speech: {
    mode: 'auto',
    verbosity: 'normal',
    announceAnchors: true,
  },
};
