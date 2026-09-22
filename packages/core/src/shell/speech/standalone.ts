/**
 * @module shell/speech/standalone
 * Standalone Mode speech synthesizer using Web Speech API with self-ducking (AG-55, AG-REV-001 §50, AG-SDS-003 §7.1).
 *
 * In Standalone Mode (sighted analysts, low-vision users, kiosk/demo contexts):
 * - Uses window.speechSynthesis for spoken output.
 * - Ducks AuraGraph's own tone bus by -6 dB under its own utterances.
 * - Restores tone bus gain seamlessly when speech completes or is cancelled.
 */

import type { AudioBus } from '../audio/bus.js';

export interface StandaloneSpeechOptions {
  bus?: AudioBus | undefined;
  synth?: SpeechSynthesis | undefined;
  rate?: number | undefined;
  pitch?: number | undefined;
  lang?: string | undefined;
  duckDepthDb?: number | undefined; // default -6 dB
}

export interface SpeakOptions {
  rate?: number | undefined;
  pitch?: number | undefined;
  lang?: string | undefined;
  priority?: 'polite' | 'assertive' | undefined;
}

export class StandaloneSpeechSynthesizer {
  private bus: AudioBus | null = null;
  private synth: SpeechSynthesis | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private duckDepthDb: number;
  private defaultRate: number;
  private defaultPitch: number;
  private defaultLang: string;
  private isDucked = false;

  constructor(options?: StandaloneSpeechOptions) {
    this.bus = options?.bus ?? null;
    this.duckDepthDb = options?.duckDepthDb ?? -6;
    this.defaultRate = options?.rate ?? 1.0;
    this.defaultPitch = options?.pitch ?? 1.0;
    this.defaultLang = options?.lang ?? 'en-US';

    if (options?.synth) {
      this.synth = options.synth;
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.synth = window.speechSynthesis;
    }
  }

  public setAudioBus(bus: AudioBus | null): void {
    this.bus = bus;
  }

  public get isSpeaking(): boolean {
    if (!this.synth) return false;
    return this.synth.speaking || this.activeUtterance !== null;
  }

  /**
   * Speaks the provided text with automatic tone bus ducking.
   */
  public speak(text: string, options?: SpeakOptions): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) {
      return Promise.resolve();
    }

    const synth = this.synth;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      // Graceful fallback in environments without Web Speech API
      return Promise.resolve();
    }

    const priority = options?.priority ?? 'polite';
    if (priority === 'assertive') {
      this.cancel();
    }

    return new Promise<void>((resolve) => {
      const utterance = new SpeechSynthesisUtterance(trimmed);
      utterance.rate = options?.rate ?? this.defaultRate;
      utterance.pitch = options?.pitch ?? this.defaultPitch;
      utterance.lang = options?.lang ?? this.defaultLang;

      this.activeUtterance = utterance;

      const finish = () => {
        if (this.activeUtterance === utterance) {
          this.activeUtterance = null;
          this.unduckAudio();
        }
        resolve();
      };

      utterance.onstart = () => {
        this.duckAudio();
      };

      utterance.onend = finish;
      utterance.onerror = finish;

      // Start ducking immediately if synthesizer has queued
      this.duckAudio();

      try {
        synth.speak(utterance);
      } catch {
        finish();
      }
    });
  }

  /**
   * Cancels any active speech and immediately restores tone bus gain.
   */
  public cancel(): void {
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        // Ignore
      }
    }
    this.activeUtterance = null;
    this.unduckAudio();
  }

  private duckAudio(): void {
    if (!this.isDucked && this.bus) {
      this.isDucked = true;
      this.bus.duck(this.duckDepthDb);
    }
  }

  private unduckAudio(): void {
    if (this.isDucked && this.bus) {
      this.isDucked = false;
      this.bus.unduck();
    }
  }

  /**
   * Cleans up all state upon instance teardown.
   */
  public destroy(): void {
    this.cancel();
    this.bus = null;
    this.synth = null;
  }
}
