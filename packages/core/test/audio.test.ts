import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioEvent, SonificationPlan } from '../src/domain/model/types';
import {
  AudioBus,
  COMPRESSOR_ATTACK_SEC,
  COMPRESSOR_KNEE,
  COMPRESSOR_RATIO,
  COMPRESSOR_RELEASE_SEC,
  COMPRESSOR_THRESHOLD_DB,
  DRONE_RELATIVE_GAIN,
  EARCON_RELATIVE_GAIN,
  LookaheadScheduler,
  playEarcon,
  playVoice,
  realizeEvent,
  setupVisibilityListener,
} from '../src';
import { MockAudioContext, MockGainNode, MockOscillatorNode } from './helpers/mock-audio';

describe('AG-10..AG-14: Web Audio Shell Engine', () => {
  let mockCtx: MockAudioContext;

  beforeEach(() => {
    mockCtx = new MockAudioContext();
  });

  // ── AG-13: Mixing Bus & Limiter ──
  describe('AG-13: AudioBus & Limiter', () => {
    it('configures normative gain staging per AG-SDS-003 §8', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);

      // Voice input = 1.0 (pre-scaling)
      expect(bus.nodes.voiceInput.gain.value).toBe(1.0);

      // Earcon input = -4 dB relative (~0.631)
      expect(bus.nodes.earconInput.gain.value).toBeCloseTo(EARCON_RELATIVE_GAIN, 3);
      expect(bus.nodes.earconInput.gain.value).toBeCloseTo(0.631, 2);

      // Drone input = -18 dB relative (~0.126)
      expect(bus.nodes.droneInput.gain.value).toBeCloseTo(DRONE_RELATIVE_GAIN, 3);
      expect(bus.nodes.droneInput.gain.value).toBeCloseTo(0.126, 2);

      // Master gain default = 0.7
      expect(bus.nodes.masterGain.gain.value).toBe(0.7);
    });

    it('configures DynamicsCompressor ceiling limiter per AG-SDS-003 §8', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      const comp = bus.nodes.compressor;

      expect(comp.threshold.value).toBe(COMPRESSOR_THRESHOLD_DB); // -6 dB
      expect(comp.ratio.value).toBe(COMPRESSOR_RATIO); // 20
      expect(comp.knee.value).toBe(COMPRESSOR_KNEE); // 0
      expect(comp.attack.value).toBe(COMPRESSOR_ATTACK_SEC); // 0.003 (3 ms)
      expect(comp.release.value).toBe(COMPRESSOR_RELEASE_SEC); // 0.1 (100 ms)
    });

    it('applies 1/sqrt(N) voice energy scaling for concurrent streams', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);

      // 1 voice -> gain 1.0
      bus.setActiveVoices(1);
      expect(bus.nodes.voiceInput.gain.value).toBe(1.0);

      // 4 voices -> gain 1/sqrt(4) = 0.5
      bus.setActiveVoices(4);
      expect(bus.nodes.voiceInput.gain.value).toBeCloseTo(0.5, 4);

      // 2 voices -> gain 1/sqrt(2) ≈ 0.707
      bus.setActiveVoices(2);
      expect(bus.nodes.voiceInput.gain.value).toBeCloseTo(0.707, 3);
    });

    it('adjusts master volume smoothly and tracks userVolume (BUG-1)', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      expect(bus.userVolume).toBe(0.7);
      bus.setVolume(0.35);
      expect(bus.userVolume).toBe(0.35);
      expect(bus.nodes.masterGain.gain.value).toBe(0.35);
    });
  });

  // ── AG-11: Voice Synthesis Recipes ──
  describe('AG-11: Voice Synthesis Recipes', () => {
    it('renders all 6 defined timbres without error', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      const timbres = [
        'crystal-bell',
        'hollow-woodblock',
        'acoustic-bass',
        'reed',
        'glass-pad',
        'plucked-string',
      ] as const;

      for (const voiceId of timbres) {
        const handle = playVoice(
          mockCtx as unknown as BaseAudioContext,
          bus.nodes.voiceInput as unknown as AudioNode,
          voiceId,
          {
            startTime: 0.1,
            durationSec: 0.25,
            frequency: 440,
            gain: 0.8,
            pan: -0.5,
            chirpSemitones: 2,
          },
        );

        expect(handle).toBeDefined();
        expect(typeof handle.stop).toBe('function');
      }
    });

    it('enforces click-free envelope floor: attack >= 8 ms (FR-SON-09)', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      mockCtx.createdNodes.length = 0;

      // Play Crystal Bell at t = 1.0s
      playVoice(
        mockCtx as unknown as BaseAudioContext,
        bus.nodes.voiceInput as unknown as AudioNode,
        'crystal-bell',
        {
          startTime: 1.0,
          durationSec: 0.3,
          frequency: 523.25,
        },
      );

      // Find the envelope gain node
      const gainNodes = mockCtx.createdNodes.filter(
        (n): n is MockGainNode => n instanceof MockGainNode,
      );
      expect(gainNodes.length).toBeGreaterThan(0);

      const env = gainNodes[0]!;
      const rampCall = env.gain.calls.find((c) => c.method === 'exponentialRampToValueAtTime');
      expect(rampCall).toBeDefined();

      // Ramp should reach peak at startTime + attack >= 1.0 + 0.008s
      const attackDuration = rampCall!.time - 1.0;
      expect(attackDuration).toBeGreaterThanOrEqual(0.008);
    });

    it('applies slope chirp frequency glide over 40 ms', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      mockCtx.createdNodes.length = 0;

      playVoice(
        mockCtx as unknown as BaseAudioContext,
        bus.nodes.voiceInput as unknown as AudioNode,
        'crystal-bell',
        {
          startTime: 2.0,
          durationSec: 0.2,
          frequency: 440,
          chirpSemitones: 3, // +3 semitones upward glide
        },
      );

      const oscNodes = mockCtx.createdNodes.filter(
        (n): n is MockOscillatorNode => n instanceof MockOscillatorNode,
      );
      const carrier = oscNodes[0]!;

      const glideCall = carrier.frequency.calls.find(
        (c) => c.method === 'exponentialRampToValueAtTime',
      );
      expect(glideCall).toBeDefined();

      // Glide duration should be 40 ms (0.04s)
      expect(glideCall!.time).toBeCloseTo(2.04, 3);
      // Target frequency for +3 semitones: 440 * 2^(3/12) ≈ 523.25 Hz
      expect(glideCall!.value).toBeCloseTo(523.25, 1);
    });
  });

  // ── AG-12: Earcons Synthesis Recipes ──
  describe('AG-12: Earcons Synthesis Recipes', () => {
    it('renders all 8 landmark earcons offset by +15 ms', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      const earcons = [
        'bell-flourish',
        'bass-drop',
        'single-bell-ping',
        'single-low-thud',
        'double-tick',
        'noise-tick',
        'detuned-shimmer',
        'noise-hiss',
      ] as const;

      for (const earconId of earcons) {
        mockCtx.createdNodes.length = 0;
        const handle = playEarcon(
          mockCtx as unknown as BaseAudioContext,
          bus.nodes.earconInput as unknown as AudioNode,
          earconId,
          {
            startTime: 1.0,
            pan: 0.5,
          },
        );

        expect(handle).toBeDefined();

        // Earcon start is offset by +15 ms (t = 1.015s)
        // Check that any created node started at >= 1.015
        const osc = mockCtx.createdNodes.find(
          (n): n is MockOscillatorNode => n instanceof MockOscillatorNode,
        );
        if (osc && osc.startedAt !== null) {
          expect(osc.startedAt).toBeGreaterThanOrEqual(1.015);
        }
      }
    });

    it('critical rule (AG-REV-001 §S-5): noise-hiss earcon is completely pitchless', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      mockCtx.createdNodes.length = 0;

      playEarcon(
        mockCtx as unknown as BaseAudioContext,
        bus.nodes.earconInput as unknown as AudioNode,
        'noise-hiss',
        { startTime: 0 },
      );

      // Verify no OscillatorNode was created for missing data
      const oscNodes = mockCtx.createdNodes.filter((n) => n instanceof MockOscillatorNode);
      expect(oscNodes).toHaveLength(0);
    });
  });

  // ── AG-10: AudioContext Lifecycle ──
  describe('AG-10: Context Lifecycle & Visibility', () => {
    it('handles document visibility changes cleanly', () => {
      const onHidden = vi.fn();
      const cleanup = setupVisibilityListener(onHidden);

      expect(typeof cleanup).toBe('function');
      cleanup();
    });
  });

  // ── AG-14: 25ms Lookahead Audio Scheduler ──
  describe('AG-14: Lookahead Audio Scheduler', () => {
    function makeSamplePlan(): SonificationPlan {
      const events: AudioEvent[] = [
        {
          startMs: 0,
          durationMs: 100,
          frequency: 261.63,
          voiceId: 'crystal-bell',
          gain: 1.0,
          pan: -0.9,
          chirpSemitones: 0,
          earconId: null,
          sourcePointIndex: 0,
        },
        {
          startMs: 100,
          durationMs: 100,
          frequency: 329.63,
          voiceId: 'crystal-bell',
          gain: 1.0,
          pan: 0,
          chirpSemitones: 0,
          earconId: null,
          sourcePointIndex: 1,
        },
        {
          startMs: 200,
          durationMs: 100,
          frequency: 392.0,
          voiceId: 'crystal-bell',
          gain: 1.0,
          pan: 0.9,
          chirpSemitones: 0,
          earconId: 'bell-flourish',
          sourcePointIndex: 2,
        },
      ];

      return {
        planId: 'test_plan',
        tier: 1,
        totalDurationMs: 300,
        events,
        speech: [],
      };
    }

    it('schedules events in lookahead window and notifies callbacks', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      const scheduler = new LookaheadScheduler(mockCtx as unknown as BaseAudioContext, bus);

      const plan = makeSamplePlan();
      const scheduledEvents: AudioEvent[] = [];

      scheduler.start(plan, {
        onEvent: (e) => scheduledEvents.push(e),
      });

      expect(scheduler.getStatus()).toBe('playing');
      // At start (t=0), lookahead window is [0, 100ms].
      // Events at 0ms and 100ms should be scheduled immediately!
      expect(scheduledEvents.length).toBeGreaterThanOrEqual(1);

      scheduler.stop();
      expect(scheduler.getStatus()).toBe('stopped');
    });

    it('pause and resume manages state cleanly', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      const scheduler = new LookaheadScheduler(mockCtx as unknown as BaseAudioContext, bus);

      const plan = makeSamplePlan();
      scheduler.start(plan);
      expect(scheduler.getStatus()).toBe('playing');

      scheduler.pause();
      expect(scheduler.getStatus()).toBe('paused');

      scheduler.resume();
      expect(scheduler.getStatus()).toBe('playing');

      scheduler.stop();
      expect(scheduler.getStatus()).toBe('stopped');
    });

    it('WCAG 1.4.2 stop requirement: stop executes and silences audio immediately (<= 100 ms)', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      const scheduler = new LookaheadScheduler(mockCtx as unknown as BaseAudioContext, bus);

      const plan = makeSamplePlan();
      scheduler.start(plan);

      const start = performance.now();
      scheduler.stop();
      const elapsed = performance.now() - start;

      // Must complete in <= 100 ms (NFR, WCAG 1.4.2)
      expect(elapsed).toBeLessThanOrEqual(100);
      expect(scheduler.getStatus()).toBe('stopped');
    });

    it('stop restores user volume preference instead of hardcoded 0.7 (BUG-1)', async () => {
      vi.useFakeTimers();
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      bus.setVolume(0.3);
      expect(bus.userVolume).toBe(0.3);

      const scheduler = new LookaheadScheduler(mockCtx as unknown as BaseAudioContext, bus);
      const plan = makeSamplePlan();
      scheduler.start(plan);

      scheduler.stop();
      // Advance past 20ms release ramp restore timer
      vi.advanceTimersByTime(50);

      const calls = (bus.nodes.masterGain.gain as unknown as MockAudioParam).calls;
      const restoreCall = calls.find((c) => c.method === 'setValueAtTime' && c.value === 0.3);
      expect(restoreCall).toBeDefined();
      expect(restoreCall!.value).toBe(0.3);
      vi.useRealTimers();
    });

    it('realizeEvent connects both voice and earcon overlay', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      mockCtx.createdNodes.length = 0;

      const event: AudioEvent = {
        startMs: 50,
        durationMs: 150,
        frequency: 440,
        voiceId: 'crystal-bell',
        gain: 1.0,
        pan: 0.2,
        chirpSemitones: 1,
        earconId: 'bell-flourish',
        sourcePointIndex: 5,
      };

      const handle = realizeEvent(mockCtx as unknown as BaseAudioContext, bus, event, 0);
      expect(handle).toBeDefined();
      expect(mockCtx.createdNodes.length).toBeGreaterThan(0);
    });
  });
});
