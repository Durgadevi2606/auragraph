import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StandaloneSpeechSynthesizer } from '../src/shell/speech/standalone.js';
import { resolveEffectiveSpeechMode, SpeechModeManager } from '../src/shell/speech/detect.js';
import type { AudioBus } from '../src/shell/audio/bus.js';
import type { LiveRegionController } from '../src/shell/a11y/regions.js';

describe('AG-55 & AG-56: Standalone Speech Synthesis & Mode Detection', () => {
  describe('AG-55: StandaloneSpeechSynthesizer with Self-Ducking', () => {
    let mockBus: {
      duck: ReturnType<typeof vi.fn>;
      unduck: ReturnType<typeof vi.fn>;
    };

    let mockSynth: {
      speaking: boolean;
      speak: ReturnType<typeof vi.fn>;
      cancel: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
      mockBus = {
        duck: vi.fn(),
        unduck: vi.fn(),
      };

      mockSynth = {
        speaking: false,
        speak: vi.fn(),
        cancel: vi.fn(),
      };

      // Mock global SpeechSynthesisUtterance if not present in Node/happy-dom
      if (typeof globalThis.SpeechSynthesisUtterance === 'undefined') {
        (globalThis as unknown as Record<string, unknown>).SpeechSynthesisUtterance = class {
          public text: string;
          public rate = 1.0;
          public pitch = 1.0;
          public lang = 'en-US';
          public onstart: (() => void) | null = null;
          public onend: (() => void) | null = null;
          public onerror: (() => void) | null = null;
          constructor(text: string) {
            this.text = text;
          }
        };
      }
    });

    it('ducks the tone bus by -6 dB during speech and unducks on completion', async () => {
      const speech = new StandaloneSpeechSynthesizer({
        bus: mockBus as unknown as AudioBus,
        synth: mockSynth as unknown as SpeechSynthesis,
      });

      let capturedUtterance: SpeechSynthesisUtterance | null = null;
      mockSynth.speak.mockImplementation((u: SpeechSynthesisUtterance) => {
        capturedUtterance = u;
      });

      const speakPromise = speech.speak('Quarter mark reached');

      // Should have ducked audio on start/queue
      expect(mockBus.duck).toHaveBeenCalledWith(-6);
      expect(mockSynth.speak).toHaveBeenCalled();
      expect(capturedUtterance).not.toBeNull();

      // Trigger utterance finish
      capturedUtterance!.onend?.();
      await speakPromise;

      // Should have unducked audio
      expect(mockBus.unduck).toHaveBeenCalled();
    });

    it('immediately cancels speech and restores bus on cancel()', () => {
      const speech = new StandaloneSpeechSynthesizer({
        bus: mockBus as unknown as AudioBus,
        synth: mockSynth as unknown as SpeechSynthesis,
      });

      speech.speak('Long statement to be interrupted');
      expect(mockBus.duck).toHaveBeenCalledWith(-6);

      speech.cancel();
      expect(mockSynth.cancel).toHaveBeenCalled();
      expect(mockBus.unduck).toHaveBeenCalled();
    });

    it('handles empty text gracefully without ducking', async () => {
      const speech = new StandaloneSpeechSynthesizer({
        bus: mockBus as unknown as AudioBus,
        synth: mockSynth as unknown as SpeechSynthesis,
      });

      await speech.speak('   ');
      expect(mockBus.duck).not.toHaveBeenCalled();
      expect(mockSynth.speak).not.toHaveBeenCalled();
    });
  });

  describe('AG-56: Speech Mode Detection Heuristic & Manager', () => {
    it('user explicit choice always overrides heuristics', () => {
      expect(resolveEffectiveSpeechMode('screen-reader', { isKiosk: true })).toBe('screen-reader');
      expect(resolveEffectiveSpeechMode('standalone', { hasVirtualCursor: true })).toBe(
        'standalone',
      );
    });

    it('defaults to screen-reader mode when auto and unknown (fail-safe principle)', () => {
      expect(resolveEffectiveSpeechMode('auto')).toBe('screen-reader');
      expect(resolveEffectiveSpeechMode(undefined)).toBe('screen-reader');
    });

    it('switches to standalone mode under kiosk or forceStandalone hints', () => {
      expect(resolveEffectiveSpeechMode('auto', { isKiosk: true })).toBe('standalone');
      expect(resolveEffectiveSpeechMode('auto', { forceStandalone: true })).toBe('standalone');
    });

    it('SpeechModeManager routes announcements to live regions in screen-reader mode', () => {
      const mockLiveRegions = {
        announcePolite: vi.fn(),
        announceAssertive: vi.fn(),
      };
      const mockSynth = {
        speak: vi.fn().mockResolvedValue(undefined),
        cancel: vi.fn(),
      };

      const manager = new SpeechModeManager('screen-reader', undefined, {
        liveRegions: mockLiveRegions as unknown as LiveRegionController,
        standaloneSynth: mockSynth as unknown as StandaloneSpeechSynthesizer,
      });

      manager.announce('Point 5: 100', { priority: 'polite' });
      expect(mockLiveRegions.announcePolite).toHaveBeenCalledWith('Point 5: 100', false);
      expect(mockSynth.speak).not.toHaveBeenCalled();

      manager.announce('Playback stopped', { priority: 'assertive' });
      expect(mockLiveRegions.announceAssertive).toHaveBeenCalledWith('Playback stopped');
      expect(mockSynth.speak).not.toHaveBeenCalled();
    });

    it('SpeechModeManager routes announcements to Web Speech in standalone mode', () => {
      const mockLiveRegions = {
        announcePolite: vi.fn(),
        announceAssertive: vi.fn(),
      };
      const mockSynth = {
        speak: vi.fn().mockResolvedValue(undefined),
        cancel: vi.fn(),
      };

      const manager = new SpeechModeManager('standalone', undefined, {
        liveRegions: mockLiveRegions as unknown as LiveRegionController,
        standaloneSynth: mockSynth as unknown as StandaloneSpeechSynthesizer,
      });

      manager.announce('Point 5: 100', { priority: 'polite' });
      expect(mockLiveRegions.announcePolite).not.toHaveBeenCalled();
      expect(mockSynth.speak).toHaveBeenCalledWith('Point 5: 100', { priority: 'polite' });
    });
  });
});
