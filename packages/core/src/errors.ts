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
  /** Invalid attach target — element not found or not an HTMLElement */
  INVALID_TARGET: 'AG-E001',
  /** Data failed schema validation */
  INVALID_DATA: 'AG-E002',
  /** Dataset too large (> 50,000 points) */
  DATA_TOO_LARGE: 'AG-E003',
  /** Empty series provided */
  EMPTY_SERIES: 'AG-E004',
  /** No adapter could read the chart */
  NO_ADAPTER: 'AG-E010',
  /** Adapter threw during extraction */
  ADAPTER_ERROR: 'AG-E011',
  /** Remote feature used without adapter or consent */
  NO_REMOTE_CONSENT: 'AG-E020',
  /** Remote service unavailable */
  REMOTE_UNAVAILABLE: 'AG-E021',
  /** AudioContext unavailable or blocked */
  NO_AUDIO_CONTEXT: 'AG-E030',
  /** Autoplay policy blocked context creation */
  AUTOPLAY_BLOCKED: 'AG-E031',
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
