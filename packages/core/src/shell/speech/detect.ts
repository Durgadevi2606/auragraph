/**
 * @module shell/speech/detect
 * Speech mode detection heuristic and mode manager (AG-56, AG-SDS-003 §7.2).
 *
 * Rules:
 * 1. User explicit choice ('screen-reader' or 'standalone') always wins (highest priority).
 * 2. When 'auto', heuristic evaluates environment hints.
 * 3. Default when unknown: 'screen-reader' (fail-safe — talking over NVDA/JAWS is catastrophic).
 */

import type { SpeechMode } from '../../domain/model/types.js';
import type { LiveRegionController } from '../a11y/regions.js';
import type { StandaloneSpeechSynthesizer } from './standalone.js';

export interface DetectionHints {
  hasVirtualCursor?: boolean | undefined;
  isKiosk?: boolean | undefined;
  forceStandalone?: boolean | undefined;
}

/**
 * Resolves effective speech mode given a preference and optional environmental hints.
 */
export function resolveEffectiveSpeechMode(
  preferredMode: SpeechMode = 'auto',
  hints?: DetectionHints,
): 'screen-reader' | 'standalone' {
  // 1. Explicit user override always takes precedence
  if (preferredMode === 'screen-reader') {
    return 'screen-reader';
  }
  if (preferredMode === 'standalone') {
    return 'standalone';
  }

  // 2. Explicit hints
  if (hints?.forceStandalone || hints?.isKiosk) {
    return 'standalone';
  }

  // 3. Fail-safe default per AG-SDS-003 §7.2
  // Silence from AuraGraph is recoverable; talking over screen reader is hostile.
  return 'screen-reader';
}

export class SpeechModeManager {
  private currentMode: SpeechMode;
  private effectiveMode: 'screen-reader' | 'standalone';
  private liveRegions: LiveRegionController | null = null;
  private standaloneSynth: StandaloneSpeechSynthesizer | null = null;

  constructor(
    preferredMode: SpeechMode = 'auto',
    hints?: DetectionHints,
    services?: {
      liveRegions?: LiveRegionController | null;
      standaloneSynth?: StandaloneSpeechSynthesizer | null;
    },
  ) {
    this.currentMode = preferredMode;
    this.effectiveMode = resolveEffectiveSpeechMode(preferredMode, hints);
    this.liveRegions = services?.liveRegions ?? null;
    this.standaloneSynth = services?.standaloneSynth ?? null;
  }

  public get mode(): SpeechMode {
    return this.currentMode;
  }

  public get effective(): 'screen-reader' | 'standalone' {
    return this.effectiveMode;
  }

  public setServices(services: {
    liveRegions?: LiveRegionController | null;
    standaloneSynth?: StandaloneSpeechSynthesizer | null;
  }): void {
    if (services.liveRegions !== undefined) this.liveRegions = services.liveRegions;
    if (services.standaloneSynth !== undefined) this.standaloneSynth = services.standaloneSynth;
  }

  public setMode(mode: SpeechMode, hints?: DetectionHints): 'screen-reader' | 'standalone' {
    this.currentMode = mode;
    this.effectiveMode = resolveEffectiveSpeechMode(mode, hints);
    return this.effectiveMode;
  }

  /**
   * Routes announcement to the correct channel according to effective speech mode.
   */
  public announce(
    message: string,
    options?: {
      priority?: 'polite' | 'assertive';
      immediate?: boolean;
    },
  ): void {
    const priority = options?.priority ?? 'polite';
    const immediate = options?.immediate ?? false;

    if (this.effectiveMode === 'screen-reader') {
      if (this.liveRegions) {
        if (priority === 'assertive') {
          this.liveRegions.announceAssertive(message);
        } else {
          this.liveRegions.announcePolite(message, immediate);
        }
      }
    } else {
      // Standalone Mode: speaks via Web Speech API with self-ducking
      if (this.standaloneSynth) {
        this.standaloneSynth.speak(message, { priority }).catch(() => {
          // Fallback ignore
        });
      }
    }
  }

  /**
   * Cancels active speech or announcements.
   */
  public cancel(): void {
    if (this.standaloneSynth) {
      this.standaloneSynth.cancel();
    }
  }

  public destroy(): void {
    this.cancel();
    this.liveRegions = null;
    this.standaloneSynth = null;
  }
}
