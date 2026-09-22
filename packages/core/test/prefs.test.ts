// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  STORAGE_KEY,
  DEFAULT_STORED_PREFERENCES,
  loadStoredPreferences,
  saveStoredPreferences,
  storedToPreferences,
  getOriginConsent,
  setOriginConsent,
  revokeOriginConsent,
  clearStoredPreferences,
  AuraGraph,
} from '../src/index.js';

describe('Preferences Persistence (AG-DFD-006 §7)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('loads default preferences when localStorage is empty', () => {
    const prefs = loadStoredPreferences();
    expect(prefs.version).toBe(1);
    expect(prefs.audio.volume).toBe(0.7);
    expect(prefs.audio.speed).toBe(1.0);
    expect(prefs.audio.scale).toBe('pentatonic');
    expect(prefs.audio.drone).toBe(false);
    expect(prefs.speech.mode).toBe('auto');
    expect(prefs.speech.verbosity).toBe('normal');
    expect(prefs.consent).toEqual({});
  });

  it('persists preferences and reloads them correctly', () => {
    saveStoredPreferences({
      audio: {
        volume: 0.85,
        speed: 1.5,
        scale: 'diatonic',
        drone: true,
        monoSafe: true,
        calmMode: false,
      },
      speech: {
        mode: 'standalone',
        verbosity: 'terse',
        announceAnchors: false,
      },
    });

    const stored = loadStoredPreferences();
    expect(stored.audio.volume).toBe(0.85);
    expect(stored.audio.speed).toBe(1.5);
    expect(stored.audio.scale).toBe('diatonic');
    expect(stored.audio.drone).toBe(true);
    expect(stored.audio.monoSafe).toBe(true);
    expect(stored.speech.mode).toBe('standalone');
    expect(stored.speech.verbosity).toBe('terse');
    expect(stored.speech.announceAnchors).toBe(false);

    // Verify localStorage key
    const raw = window.localStorage.getItem(STORAGE_KEY);
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    expect(parsed.version).toBe(1);
    expect(parsed.audio.volume).toBe(0.85);
  });

  it('clamps out-of-range values and invalid enums on load', () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        audio: {
          volume: 2.5, // exceeds 1.0
          speed: 0.1, // below 0.5
          scale: 'invalid-scale',
        },
        speech: {
          mode: 'unknown-mode',
          verbosity: 'ultra-fast',
        },
      }),
    );

    const prefs = loadStoredPreferences();
    expect(prefs.audio.volume).toBe(1.0);
    expect(prefs.audio.speed).toBe(0.5);
    expect(prefs.audio.scale).toBe('pentatonic');
    expect(prefs.speech.mode).toBe('auto');
    expect(prefs.speech.verbosity).toBe('normal');
  });

  it('gracefully recovers from corrupt JSON without throwing', () => {
    window.localStorage.setItem(STORAGE_KEY, '{ invalid JSON! ::::');

    const prefs = loadStoredPreferences();
    expect(prefs).toEqual(DEFAULT_STORED_PREFERENCES);
  });

  it('gracefully recovers when localStorage throws SecurityError or QuotaExceededError', () => {
    vi.spyOn(window.Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError: The operation is insecure.');
    });

    const prefs = loadStoredPreferences();
    expect(prefs).toEqual(DEFAULT_STORED_PREFERENCES);

    vi.spyOn(window.Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError: Storage quota exceeded.');
    });

    // Should not throw
    expect(() => {
      saveStoredPreferences({ audio: { volume: 0.5 } });
    }).not.toThrow();
  });

  it('manages per-origin consent with expiration and revocation', () => {
    const origin = 'https://example.com';
    setOriginConsent(origin, { remoteDescribe: true, remoteOcr: false }, 1000);

    const consent = getOriginConsent(origin);
    expect(consent).not.toBeNull();
    expect(consent?.remoteDescribe).toBe(true);
    expect(consent?.remoteOcr).toBe(false);

    // Revoke
    revokeOriginConsent(origin);
    expect(getOriginConsent(origin)).toBeNull();

    // Expire
    setOriginConsent(origin, { remoteDescribe: true }, 50);
    // Simulate passage of time
    const expiredConsent = {
      remoteDescribe: true,
      remoteOcr: false,
      grantedAt: Date.now() - 200,
      expiresAt: Date.now() - 100, // expired in the past
    };
    saveStoredPreferences({
      consent: { [origin]: expiredConsent },
    });

    expect(getOriginConsent(origin)).toBeNull();
  });

  it('clears stored preferences completely', () => {
    saveStoredPreferences({ audio: { volume: 0.3 } });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeTruthy();

    clearStoredPreferences();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('maps between StoredPreferences and domain Preferences correctly', () => {
    const stored = loadStoredPreferences();
    const domain = storedToPreferences(stored);

    expect(domain.audio.volume).toBe(stored.audio.volume);
    expect(domain.audio.speed).toBe(stored.audio.speed);
    expect(domain.audio.scale).toBe(stored.audio.scale);
    expect(domain.audio.referenceDrone).toBe(stored.audio.drone);
    expect(domain.speech.mode).toBe(stored.speech.mode);
  });

  it('integrates with AuraGraphInstance and persists speed and volume updates', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);

    const inst = AuraGraph.attach(container, {
      data: {
        title: 'Prefs Test',
        series: [
          {
            name: 'S1',
            points: [
              { x: 1, y: 10 },
              { x: 2, y: 20 },
            ],
          },
        ],
      },
    });

    // Default speed
    expect(inst.preferences.audio.speed).toBe(1.0);

    // Update preferences
    inst.updatePreferences({
      audio: { speed: 1.75, volume: 0.9 },
    });

    expect(inst.preferences.audio.speed).toBe(1.75);
    expect(inst.preferences.audio.volume).toBe(0.9);

    // Verify written to storage
    const stored = loadStoredPreferences();
    expect(stored.audio.speed).toBe(1.75);
    expect(stored.audio.volume).toBe(0.9);

    inst.detach();
    container.remove();
  });
});
