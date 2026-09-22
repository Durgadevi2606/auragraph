/**
 * @module shell/prefs/storage
 * Safe persistent preferences storage via localStorage.
 *
 * Rules (AG-DFD-006 §7, AG-SAD-007 §8.2):
 * - Key: "auragraph.prefs.v1"
 * - Every read/write wrapped in try/catch (private mode, blocked storage, quota)
 * - Missing or corrupt -> defaults, never a crash
 * - No chart data, no PII, no identifiers ever written
 * - Consent is per-origin and expires (default 180 days)
 */

import {
  DEFAULT_PREFERENCES,
  Preferences,
  ScaleType,
  SpeechMode,
  Verbosity,
} from '../../domain/model/types.js';

export const STORAGE_KEY = 'auragraph.prefs.v1';

export const DEFAULT_CONSENT_DURATION_MS = 180 * 24 * 60 * 60 * 1000; // 180 days

export interface ConsentRecord {
  readonly remoteDescribe: boolean;
  readonly remoteOcr: boolean;
  readonly grantedAt: number;
  readonly expiresAt: number;
}

export interface StoredA11yPreferences {
  readonly hasSeenCalibration: boolean;
}

export interface StoredAudioPreferences {
  readonly volume: number;
  readonly speed: number;
  readonly scale: ScaleType;
  readonly drone: boolean;
  readonly monoSafe: boolean;
  readonly calmMode: boolean;
}

export interface StoredSpeechPreferences {
  readonly mode: SpeechMode;
  readonly verbosity: Verbosity;
  readonly announceAnchors: boolean;
}

export interface StoredPreferences {
  readonly version: 1;
  readonly audio: StoredAudioPreferences;
  readonly speech: StoredSpeechPreferences;
  readonly a11y: StoredA11yPreferences;
  readonly consent: Record<string, ConsentRecord>;
}

export const DEFAULT_STORED_PREFERENCES: StoredPreferences = {
  version: 1,
  audio: {
    volume: DEFAULT_PREFERENCES.audio.volume,
    speed: DEFAULT_PREFERENCES.audio.speed,
    scale: DEFAULT_PREFERENCES.audio.scale,
    drone: DEFAULT_PREFERENCES.audio.referenceDrone,
    monoSafe: DEFAULT_PREFERENCES.audio.monoSafe,
    calmMode: DEFAULT_PREFERENCES.audio.calmMode,
  },
  speech: {
    mode: DEFAULT_PREFERENCES.speech.mode,
    verbosity: DEFAULT_PREFERENCES.speech.verbosity,
    announceAnchors: DEFAULT_PREFERENCES.speech.announceAnchors,
  },
  a11y: {
    hasSeenCalibration: false,
  },
  consent: {},
};

/**
 * Safely retrieve the browser's localStorage or return null if blocked / unavailable.
 */
function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // SecurityError / Private mode / Disabled localStorage
  }
  return null;
}

/**
 * Validate and sanitize loaded preferences, ensuring required structure and numeric bounds.
 */
function sanitizeLoadedPreferences(input: unknown): StoredPreferences {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_STORED_PREFERENCES };
  }

  const raw = input as Record<string, unknown>;
  const rawAudio = (raw.audio && typeof raw.audio === 'object' ? raw.audio : {}) as Record<
    string,
    unknown
  >;
  const rawSpeech = (raw.speech && typeof raw.speech === 'object' ? raw.speech : {}) as Record<
    string,
    unknown
  >;
  const rawA11y = (raw.a11y && typeof raw.a11y === 'object' ? raw.a11y : {}) as Record<
    string,
    unknown
  >;
  const rawConsent = (raw.consent && typeof raw.consent === 'object' ? raw.consent : {}) as Record<
    string,
    unknown
  >;

  // Audio sanitization
  const volume =
    typeof rawAudio.volume === 'number' && Number.isFinite(rawAudio.volume)
      ? Math.max(0, Math.min(1, rawAudio.volume))
      : DEFAULT_STORED_PREFERENCES.audio.volume;

  const speed =
    typeof rawAudio.speed === 'number' && Number.isFinite(rawAudio.speed)
      ? Math.max(0.5, Math.min(3.0, rawAudio.speed))
      : DEFAULT_STORED_PREFERENCES.audio.speed;

  const scale: ScaleType =
    rawAudio.scale === 'diatonic' ||
    rawAudio.scale === 'chromatic' ||
    rawAudio.scale === 'pentatonic'
      ? rawAudio.scale
      : DEFAULT_STORED_PREFERENCES.audio.scale;

  const drone =
    typeof rawAudio.drone === 'boolean'
      ? rawAudio.drone
      : typeof rawAudio.referenceDrone === 'boolean'
        ? rawAudio.referenceDrone
        : DEFAULT_STORED_PREFERENCES.audio.drone;

  const monoSafe =
    typeof rawAudio.monoSafe === 'boolean'
      ? rawAudio.monoSafe
      : DEFAULT_STORED_PREFERENCES.audio.monoSafe;

  const calmMode =
    typeof rawAudio.calmMode === 'boolean'
      ? rawAudio.calmMode
      : DEFAULT_STORED_PREFERENCES.audio.calmMode;

  // Speech sanitization
  const mode: SpeechMode =
    rawSpeech.mode === 'screen-reader' ||
    rawSpeech.mode === 'standalone' ||
    rawSpeech.mode === 'auto'
      ? rawSpeech.mode
      : DEFAULT_STORED_PREFERENCES.speech.mode;

  const verbosity: Verbosity =
    rawSpeech.verbosity === 'terse' ||
    rawSpeech.verbosity === 'verbose' ||
    rawSpeech.verbosity === 'normal'
      ? rawSpeech.verbosity
      : DEFAULT_STORED_PREFERENCES.speech.verbosity;

  const announceAnchors =
    typeof rawSpeech.announceAnchors === 'boolean'
      ? rawSpeech.announceAnchors
      : DEFAULT_STORED_PREFERENCES.speech.announceAnchors;

  // A11y sanitization
  const hasSeenCalibration =
    typeof rawA11y.hasSeenCalibration === 'boolean'
      ? rawA11y.hasSeenCalibration
      : DEFAULT_STORED_PREFERENCES.a11y.hasSeenCalibration;

  // Consent sanitization (purging expired entries)
  const now = Date.now();
  const consent: Record<string, ConsentRecord> = {};
  for (const [origin, record] of Object.entries(rawConsent)) {
    if (record && typeof record === 'object') {
      const rec = record as Record<string, unknown>;
      const expiresAt = typeof rec.expiresAt === 'number' ? rec.expiresAt : 0;
      if (expiresAt > now) {
        consent[origin] = {
          remoteDescribe: Boolean(rec.remoteDescribe),
          remoteOcr: Boolean(rec.remoteOcr),
          grantedAt: typeof rec.grantedAt === 'number' ? rec.grantedAt : now,
          expiresAt,
        };
      }
    }
  }

  return {
    version: 1,
    audio: {
      volume,
      speed,
      scale,
      drone,
      monoSafe,
      calmMode,
    },
    speech: {
      mode,
      verbosity,
      announceAnchors,
    },
    a11y: {
      hasSeenCalibration,
    },
    consent,
  };
}

/**
 * Load preferences from localStorage.
 * Always returns a valid StoredPreferences object. Never throws.
 */
export function loadStoredPreferences(): StoredPreferences {
  const storage = getStorage();
  if (!storage) {
    return { ...DEFAULT_STORED_PREFERENCES };
  }

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_STORED_PREFERENCES };
    }
    const parsed = JSON.parse(raw);
    return sanitizeLoadedPreferences(parsed);
  } catch {
    // JSON parse error or Storage read exception -> return defaults safely
    return { ...DEFAULT_STORED_PREFERENCES };
  }
}

export interface PreferencesUpdates {
  readonly audio?: Partial<StoredAudioPreferences>;
  readonly speech?: Partial<StoredSpeechPreferences>;
  readonly a11y?: Partial<StoredA11yPreferences>;
  readonly consent?: Record<string, ConsentRecord>;
}

/**
 * Save preferences into localStorage.
 * Merges with existing stored data. Never throws.
 */
export function saveStoredPreferences(updates: PreferencesUpdates): void {
  const storage = getStorage();
  if (!storage) return;

  try {
    const current = loadStoredPreferences();
    const merged: StoredPreferences = {
      version: 1,
      audio: {
        ...current.audio,
        ...(updates.audio ?? {}),
      },
      speech: {
        ...current.speech,
        ...(updates.speech ?? {}),
      },
      a11y: {
        ...current.a11y,
        ...(updates.a11y ?? {}),
      },
      consent: {
        ...current.consent,
        ...(updates.consent ?? {}),
      },
    };

    const sanitized = sanitizeLoadedPreferences(merged);
    storage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // QuotaExceededError or write restriction -> safe silent fail
  }
}

/**
 * Convert StoredPreferences to the domain Preferences object.
 */
export function storedToPreferences(stored: StoredPreferences): Preferences {
  return {
    audio: {
      volume: stored.audio.volume,
      speed: stored.audio.speed,
      scale: stored.audio.scale,
      referenceDrone: stored.audio.drone,
      monoSafe: stored.audio.monoSafe,
      calmMode: stored.audio.calmMode,
    },
    speech: {
      mode: stored.speech.mode,
      verbosity: stored.speech.verbosity,
      announceAnchors: stored.speech.announceAnchors,
    },
  };
}

/**
 * Retrieve consent for a specific origin.
 * Returns null if not found or expired.
 */
export function getOriginConsent(origin: string): ConsentRecord | null {
  const prefs = loadStoredPreferences();
  const consent = prefs.consent[origin];
  if (!consent) return null;

  if (Date.now() > consent.expiresAt) {
    revokeOriginConsent(origin);
    return null;
  }

  return consent;
}

/**
 * Grant or update consent for a specific origin with automatic expiry.
 */
export function setOriginConsent(
  origin: string,
  consent: { remoteDescribe?: boolean; remoteOcr?: boolean },
  durationMs: number = DEFAULT_CONSENT_DURATION_MS,
): void {
  const now = Date.now();
  const current = loadStoredPreferences();
  const record: ConsentRecord = {
    remoteDescribe: Boolean(consent.remoteDescribe),
    remoteOcr: Boolean(consent.remoteOcr),
    grantedAt: now,
    expiresAt: now + durationMs,
  };

  saveStoredPreferences({
    consent: {
      ...current.consent,
      [origin]: record,
    },
  });
}

/**
 * Revoke consent for a specific origin.
 */
export function revokeOriginConsent(origin: string): void {
  const current = loadStoredPreferences();
  if (!(origin in current.consent)) return;

  const nextConsent = { ...current.consent };
  delete nextConsent[origin];

  const storage = getStorage();
  if (!storage) return;

  try {
    const updated: StoredPreferences = {
      ...current,
      consent: nextConsent,
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Clear all AuraGraph preferences from storage.
 */
export function clearStoredPreferences(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
