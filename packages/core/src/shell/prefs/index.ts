/**
 * @module shell/prefs
 * Preferences persistence via localStorage.
 * IMPURE — reads/writes localStorage safely.
 *
 * Rules (AG-DFD-006 §7):
 * - Every read/write wrapped in try/catch (private mode, blocked storage, quota)
 * - Missing or corrupt -> defaults, never a crash
 * - No chart data, no PII, no identifiers ever written
 * - Consent is per-origin and expires (default 180 days)
 * - Key: "auragraph.prefs.v1"
 */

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
} from './storage.js';

export type {
  ConsentRecord,
  StoredA11yPreferences,
  StoredAudioPreferences,
  StoredSpeechPreferences,
  StoredPreferences,
  PreferencesUpdates,
} from './storage.js';
