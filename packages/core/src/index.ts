/**
 * @auragraph/core — Public API Surface
 *
 * AuraGraph is an embeddable TypeScript library that makes web charts
 * explorable by ear and keyboard for blind and low-vision users.
 *
 * GRAMMAR VERSION: ASL-1
 * Changing timbre/earcon meaning is a breaking change for users'
 * learned associations, even though it is not a code break.
 * (AG-TSS-008 §9)
 *
 * @packageDocumentation
 */

// ── Re-export public types ──
export type {
  ChartModel,
  ChartModelInput,
  ChartType,
  DataPoint,
  DataPointInput,
  Series,
  SeriesInput,
  Axis,
  AxisInput,
  AxisType,
  ScaleMode,
  ScaleType,
  VoiceId,
  LandmarkType,
  EarconId,
  ExtractionTier,
  Provenance,
  Landmark,
  SeriesStats,
  TrendDirection,
  Analysis,
  AudioEvent,
  SpeechEvent,
  SonificationPlan,
  Tier,
  SpeechMode,
  Verbosity,
  InstanceStatus,
  Preferences,
  AudioPreferences,
  SpeechPreferences,
  MultiSeriesMode,
} from './domain/model/types.js';

export { DEFAULT_PREFERENCES } from './domain/model/types.js';

// ── Re-export validation ──
export { parseChartModel } from './domain/model/validate.js';
export type { ParseResult } from './domain/model/validate.js';
export {
  sanitizeString,
  sanitizeTitle,
  sanitizeLabel,
  coerceY,
  coerceX,
  findPollutionKey,
  MAX_TITLE_LENGTH,
  MAX_LABEL_LENGTH,
  MAX_POINTS,
  MAX_SERIES_CONCURRENT,
} from './domain/model/sanitize.js';

// ── Re-export mapping ──
export {
  valueToMidi,
  midiToFrequency,
  snapToScale,
  normalizeValue,
  generateScaleNotes,
  indexToPan,
  computeSlopeChirp,
  calculateOverviewTiming,
  getVoiceRegister,
  MIDI_C2,
  MIDI_C3,
  MIDI_C6,
  MIDI_C7,
  PAN_MIN,
  PAN_MAX,
  A4_FREQUENCY,
  A4_MIDI,
  SLOPE_FLAT_THRESHOLD,
  MAX_CHIRP_SEMITONES,
  PENTATONIC_INTERVALS,
  DIATONIC_INTERVALS,
  CHROMATIC_INTERVALS,
} from './domain/mapping/index.js';
export type {
  ValueToMidiOptions,
  IndexToPanOptions,
  SlopeChirpResult,
  OverviewTiming,
  VoiceRegister,
} from './domain/mapping/index.js';

// ── Re-export analysis ──
export {
  computeStats,
  detectLandmarks,
  lttb,
  analyzeModel,
  analyzeShape,
  MAX_LANDMARKS_DEFAULT,
  MIN_PROMINENCE_THRESHOLD,
} from './domain/analysis/index.js';
export type { ShapeDescriptor, CurveShape } from './domain/analysis/index.js';

// ── Re-export planner ──
export { buildPlan } from './domain/planner/index.js';
export type { PlanOptions } from './domain/planner/index.js';

// ── Re-export formatter ──
export {
  formatPointAnnouncement,
  formatDetailedPoint,
  formatShapeDigest,
  formatPreamble,
  formatLandmarkTag,
  formatChartTypeName,
  withArticle,
  LANDMARK_NAMES,
} from './domain/formatter/index.js';
export type { FormatPointOptions, FormatDetailedPointOptions } from './domain/formatter/index.js';

// ── Re-export FSM ──
export {
  createCursor,
  moveNext,
  movePrev,
  jumpForward,
  jumpBackward,
  moveToStart,
  moveToEnd,
  moveNextSeries,
  movePrevSeries,
  soloSeries,
  moveToPoint,
  createTierMachine,
  transitionTier,
} from './domain/fsm/index.js';
export type { CursorState, MoveResult, TierMachineState, TierEvent } from './domain/fsm/index.js';

// ── Re-export audio engine (shell) ──
export {
  getAudioContext,
  ensureAudioContext,
  closeAudioContext,
  setupVisibilityListener,
  AudioBus,
  playVoice,
  playEarcon,
  realizeEvent,
  startReferenceDrone,
  playCalibrationTone,
  EARCON_RELATIVE_GAIN,
  DRONE_RELATIVE_GAIN,
  COMPRESSOR_THRESHOLD_DB,
  COMPRESSOR_RATIO,
  COMPRESSOR_KNEE,
  COMPRESSOR_ATTACK_SEC,
  COMPRESSOR_RELEASE_SEC,
} from './shell/audio/index.js';
export type {
  AudioBusNodes,
  PlayVoiceOptions,
  ActiveVoiceHandle,
  PlayEarconOptions,
  ActiveEarconHandle,
  RealizedEventHandle,
  DroneOptions,
  DroneHandle,
  CalibrationOptions,
  CalibrationHandle,
} from './shell/audio/index.js';

// ── Re-export scheduler (shell) ──
export {
  LookaheadScheduler,
  SCHEDULER_INTERVAL_MS,
  SCHEDULER_LOOKAHEAD_MS,
} from './shell/scheduler/index.js';
export type { SchedulerStatus, SchedulerCallbacks } from './shell/scheduler/index.js';

// ── Re-export a11y DOM (shell) ──
export {
  mountA11yTree,
  RovingTabindexManager,
  LiveRegionController,
  buildAccessibleTable,
  toggleAccessibleTable,
} from './shell/a11y/index.js';
export type {
  A11yTreeOptions,
  A11yTreeHandle,
  PointLocation,
  LiveRegionOptions,
} from './shell/a11y/index.js';

// ── Re-export preferences (shell) ──
export {
  STORAGE_KEY,
  DEFAULT_CONSENT_DURATION_MS,
  DEFAULT_STORED_PREFERENCES,
  loadStoredPreferences,
  saveStoredPreferences,
  storedToPreferences,
  getOriginConsent,
  setOriginConsent,
  revokeOriginConsent,
  clearStoredPreferences,
} from './shell/prefs/index.js';
export type {
  ConsentRecord,
  StoredA11yPreferences,
  StoredAudioPreferences,
  StoredSpeechPreferences,
  StoredPreferences,
  PreferencesUpdates,
} from './shell/prefs/index.js';

// ── Re-export input (shell) ──
export { bindKeyboardController, bindTouchController } from './shell/input/index.js';
export type { KeyboardActions, TouchHandlers, TouchOptions, TouchControllerHandle } from './shell/input/index.js';

// ── Re-export speech (shell) ──
export { StandaloneSpeechSynthesizer, SpeechModeManager, resolveEffectiveSpeechMode } from './shell/speech/index.js';
export type { StandaloneSpeechOptions, SpeakOptions, DetectionHints } from './shell/speech/index.js';

// ── Re-export audio pooling (shell) ──
export { VoicePool } from './shell/audio/index.js';
export type { PooledVoiceGraph } from './shell/audio/index.js';

// ── Re-export adapter framework ──
export { AdapterRegistry, globalAdapterRegistry } from './adapter.js';
export type { DataSourceAdapter, LadderExtractionResult, LazyAdapterDefinition } from './adapter.js';

// ── Re-export instance and public AuraGraph orchestrator ──
export { AuraGraph, AuraGraphInstance } from './instance.js';
export type {
  AttachOptions,
  ReadyEvent,
  TierChangeEvent,
  PointFocusEvent,
  PlaybackEndEvent,
  Events,
} from './instance.js';

// ── Re-export errors ──
export { AuraGraphError, ErrorCode } from './errors.js';
export type { ErrorCodeValue } from './errors.js';

// ── Version constants ──

/** Library version — follows SemVer strictly */
export const VERSION = '0.0.1';

/**
 * Sound grammar version.
 * Changing this is a BREAKING CHANGE for users' learned associations.
 * Requires a major version + release-note guidance.
 * Muscle memory is an API. (AG-TSS-008 §9)
 */
export const GRAMMAR_VERSION = 'ASL-1';
