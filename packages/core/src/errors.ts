/**
 * @module errors
 * Typed errors with stable codes per AG-API-009 §6.
 * Rule: no silent failures. Every error is either auto-recovered
 * down a defined ladder or announced to the user in plain language.
 */

/**
 * Stable error codes for AuraGraph.
 * These are part of the public API and must never be reused
 * for a different meaning (AG-API-009 §7).
 */
export const ErrorCode = {
  // ── Target & Data Errors (E00x) ──

  /** Invalid attach target — element not found or not an HTMLElement */
  INVALID_TARGET: 'AG-E001',
  /** Data failed schema validation */
  INVALID_DATA: 'AG-E002',
  /** Dataset too large (> 50,000 points) */
  DATA_TOO_LARGE: 'AG-E003',
  /** Empty series provided */
  EMPTY_SERIES: 'AG-E004',
  /** Chart model missing required fields */
  INCOMPLETE_MODEL: 'AG-E005',
  /** Unsupported chart type */
  UNSUPPORTED_CHART_TYPE: 'AG-E006',

  // ── Adapter & Extraction Errors (E01x) ──

  /** No adapter could read the chart */
  NO_ADAPTER: 'AG-E010',
  /** Adapter threw during extraction */
  ADAPTER_ERROR: 'AG-E011',
  /** All adapters in ladder failed — falling through to direct input */
  LADDER_EXHAUSTED: 'AG-E012',
  /** Extraction produced warnings (data may be estimated) */
  EXTRACTION_WARNINGS: 'AG-E013',
  /** Adapter returned async result where sync was required */
  ASYNC_NOT_SUPPORTED: 'AG-E014',

  // ── Remote / Network Errors (E02x) ──

  /** Remote feature used without adapter or consent */
  NO_REMOTE_CONSENT: 'AG-E020',
  /** Remote service unavailable */
  REMOTE_UNAVAILABLE: 'AG-E021',
  /** Network egress attempted (violates ADR-001 local-first) */
  NETWORK_EGRESS: 'AG-E022',

  // ── Audio Errors (E03x) ──

  /** AudioContext unavailable or blocked */
  NO_AUDIO_CONTEXT: 'AG-E030',
  /** Autoplay policy blocked context creation */
  AUTOPLAY_BLOCKED: 'AG-E031',
  /** Scheduler failed to start or resume */
  SCHEDULER_ERROR: 'AG-E032',
  /** Audio rendering produced clipping (sample > 1.0) */
  AUDIO_CLIPPING: 'AG-E033',

  // ── Accessibility Errors (E04x) ──

  /** A11y tree failed to mount or unmount */
  A11Y_MOUNT_ERROR: 'AG-E040',
  /** Screen reader announcement failed */
  ANNOUNCEMENT_ERROR: 'AG-E041',
  /** Keyboard handler binding failed */
  KEYBOARD_BIND_ERROR: 'AG-E042',

  // ── Preference Errors (E05x) ──

  /** localStorage read/write failed */
  PREFS_STORAGE_ERROR: 'AG-E050',
  /** Preference value out of valid range */
  PREFS_INVALID_VALUE: 'AG-E051',
} as const;

export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

/**
 * Typed error class for AuraGraph.
 * Every error carries a stable code, recoverability flag,
 * and optional structured details (e.g., which field failed validation).
 *
 * Rule from AG-AI-BUILD-PROMPT: no bare string throws, no silent swallows.
 */
export class AuraGraphError extends Error {
  readonly code: ErrorCodeValue;
  readonly instanceId: string | undefined;
  readonly recoverable: boolean;
  readonly details: Record<string, unknown> | undefined;

  constructor(
    code: ErrorCodeValue,
    message: string,
    options?: {
      instanceId?: string;
      recoverable?: boolean;
      details?: Record<string, unknown>;
      cause?: unknown;
    },
  ) {
    super(message, { cause: options?.cause });
    this.name = 'AuraGraphError';
    this.code = code;
    this.instanceId = options?.instanceId;
    this.recoverable = options?.recoverable ?? false;
    this.details = options?.details;
  }
}
