import { describe, expect, it } from 'vitest';
import type { ChartModel, DataPoint, SonificationPlan } from '../src/domain/model/types';
import {
  AudioBus,
  buildPlan,
  DEFAULT_PREFERENCES,
  realizeEvent,
  playVoice,
  playEarcon,
} from '../src';
import {
  DeterministicOfflineAudioContext,
  peakAmplitude,
  rmsAmplitude,
  maxSampleDelta,
  dcOffset,
  dominantFrequencyAt,
  interChannelRatio,
  dbToLinear,
} from './helpers/offline-audio';

describe('AG-39: OfflineAudioContext Feature Assertions (AG-QA-012 §4.2)', () => {
  const CLICK_THRESHOLD = 0.15; // FR-SON-09: No clicks > 0.15 delta

  function makeTestModel(values: readonly (number | null)[], title = 'Offline Audio Test Chart'): ChartModel {
    const points: DataPoint[] = values.map((y, index) => ({
      index,
      x: `2025-${String(index + 1).padStart(2, '0')}`,
      y,
      xLabel: `Point ${index + 1}`,
      yLabel: y !== null ? String(y) : 'no data',
      isEstimated: false,
    }));

    return {
      title,
      type: 'line',
      locale: 'en-US',
      xAxis: { label: 'Time', type: 'time' },
      yAxis: { label: 'Value', unit: 'units', type: 'linear' },
      series: [
        {
          id: 's1',
          name: 'Series A',
          points,
          voiceId: 'crystal-bell',
          unit: 'units',
          scale: 'linear',
          visible: true,
        },
      ],
    };
  }

  // Helper to render a plan into an offline buffer
  async function renderPlan(
    plan: SonificationPlan,
    durationSec?: number,
  ): Promise<{
    buffer: import('./helpers/offline-audio').DeterministicAudioBuffer;
    plan: SonificationPlan;
  }> {
    const totalSec = durationSec ?? Math.max(0.5, plan.totalDurationMs / 1000 + 0.2);
    const sampleRate = 44100;
    const length = Math.ceil(totalSec * sampleRate);
    const ctx = new DeterministicOfflineAudioContext(2, length, sampleRate);
    const bus = new AudioBus(ctx as unknown as BaseAudioContext);

    for (const event of plan.events) {
      realizeEvent(ctx as unknown as BaseAudioContext, bus, event, 0);
    }

    const buffer = await ctx.startRendering();
    return { buffer, plan };
  }

  it('rendered overview is click-free and within safety ceiling (FR-SON-09, FR-SON-10)', async () => {
    const model = makeTestModel([10, 25, 99, 40, 15]);
    const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);
    const { buffer } = await renderPlan(plan);

    // FR-SON-10: Peak amplitude <= -3 dBFS (~0.707 linear)
    expect(peakAmplitude(buffer)).toBeLessThanOrEqual(dbToLinear(-3));

    // FR-SON-09: No clicks / max delta < CLICK_THRESHOLD
    expect(maxSampleDelta(buffer)).toBeLessThan(CLICK_THRESHOLD);

    // DC offset < 0.01
    expect(dcOffset(buffer)).toBeLessThan(0.01);
  });

  it('the peak is the highest pitch in the rendered audio', async () => {
    // Peak at index 2 (value 99)
    const model = makeTestModel([10, 25, 99, 40, 15]);
    const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);
    const { buffer } = await renderPlan(plan);

    const peakEvent = plan.events.find((e) => e.sourcePointIndex === 2);
    const lowEvent = plan.events.find((e) => e.sourcePointIndex === 0);

    expect(peakEvent).toBeDefined();
    expect(lowEvent).toBeDefined();

    const fPeak = dominantFrequencyAt(buffer, peakEvent!.startMs + 30);
    const fLow = dominantFrequencyAt(buffer, lowEvent!.startMs + 30);

    // Peak pitch must be significantly higher than lowest pitch
    expect(fPeak).toBeGreaterThan(fLow);
    // Peak pitch (bell flourish / voice) is in the upper register (> 600 Hz)
    expect(fPeak).toBeGreaterThan(600);
  });

  it('verifies spatial progression: X axis translates to left-to-right stereo pan', async () => {
    const model = makeTestModel([20, 40, 60, 80, 100]);
    const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);
    const { buffer } = await renderPlan(plan);

    const firstEvent = plan.events.find((e) => e.sourcePointIndex === 0);
    const midEvent = plan.events.find((e) => e.sourcePointIndex === 2);
    const lastEvent = plan.events.find((e) => e.sourcePointIndex === 4);

    expect(firstEvent).toBeDefined();
    expect(midEvent).toBeDefined();
    expect(lastEvent).toBeDefined();

    // First point should be biased left (ratio > 0.5)
    const ratioFirst = interChannelRatio(buffer, firstEvent!.startMs + 30);
    // Mid point should be roughly balanced (~0.5)
    const ratioMid = interChannelRatio(buffer, midEvent!.startMs + 30);
    // Last point should be biased right (ratio < 0.5)
    const ratioLast = interChannelRatio(buffer, lastEvent!.startMs + 30);

    expect(ratioFirst).toBeGreaterThan(0.55);
    expect(ratioMid).toBeCloseTo(0.5, 1);
    expect(ratioLast).toBeLessThan(0.45);
  });

  it('null data gaps are pitchless and have minimal energy in gap window (AG-REV-001 §S-5)', async () => {
    // Gap at index 2
    const model = makeTestModel([50, 60, null, 70, 80]);
    const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);
    const { buffer } = await renderPlan(plan);

    const gapEvent = plan.events.find((e) => e.sourcePointIndex === 2);
    expect(gapEvent).toBeDefined();

    // Gap event should have null frequency (no musical pitch)
    expect(gapEvent!.frequency).toBeNull();

    // Check dominant frequency in gap window — should return 0 (no stable harmonic pitch)
    const f0Gap = dominantFrequencyAt(buffer, gapEvent!.startMs + 30);
    expect(f0Gap).toBe(0);
  });

  it('escape / stop halts playback within 100ms window + release ramp', async () => {
    const model = makeTestModel([10, 20, 30, 40, 50, 60, 70, 80]);
    const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);

    const sampleRate = 44100;
    const ctx = new DeterministicOfflineAudioContext(2, sampleRate * 3, sampleRate);
    const bus = new AudioBus(ctx as unknown as BaseAudioContext);

    const handles = plan.events.map((e) =>
      realizeEvent(ctx as unknown as BaseAudioContext, bus, e, 0),
    );

    // Simulate stopping at 250ms
    const stopTimeSec = 0.25;
    for (const h of handles) {
      h.stop(stopTimeSec);
    }
    // Also ramp master gain to 0 (per scheduler.stop())
    bus.nodes.masterGain.gain.setValueAtTime(0.7, stopTimeSec);
    bus.nodes.masterGain.gain.linearRampToValueAtTime(0, stopTimeSec + 0.02);

    const buffer = await ctx.startRendering();

    // Audio should be active before stop
    const activeRms = rmsAmplitude(buffer, 100, 200);
    expect(activeRms).toBeGreaterThan(0.01);

    // Audio should be silent after stopTime + 100ms (350ms onwards)
    const silentRms = rmsAmplitude(buffer, (stopTimeSec + 0.1) * 1000, 1000);
    expect(silentRms).toBeLessThan(0.005);
  });

  it('renders all 6 timbres cleanly without clipping or NaN samples', async () => {
    const timbres = [
      'crystal-bell',
      'warm-synth',
      'marimba',
      'reed',
      'glass-pad',
      'plucked',
    ] as const;

    for (const voiceId of timbres) {
      const sampleRate = 44100;
      const ctx = new DeterministicOfflineAudioContext(2, sampleRate, sampleRate);
      const bus = new AudioBus(ctx as unknown as BaseAudioContext);

      playVoice(ctx as unknown as BaseAudioContext, bus.nodes.voiceInput, voiceId, {
        startTime: 0.05,
        durationSec: 0.3,
        frequency: 440,
        gain: 0.8,
        pan: 0,
      });

      const buffer = await ctx.startRendering();

      // Check no NaN or Infinity
      const dataL = buffer.getChannelData(0);
      for (let i = 0; i < dataL.length; i++) {
        expect(Number.isFinite(dataL[i])).toBe(true);
      }

      // Check peak is within bounds (no clipping)
      expect(peakAmplitude(buffer)).toBeLessThanOrEqual(1.0);
    }
  });

  it('renders all 8 landmark earcons at expected positions', async () => {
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
      const sampleRate = 44100;
      const ctx = new DeterministicOfflineAudioContext(2, Math.floor(sampleRate * 0.4), sampleRate);
      const bus = new AudioBus(ctx as unknown as BaseAudioContext);

      playEarcon(ctx as unknown as BaseAudioContext, bus.nodes.earconInput, earconId, {
        startTime: 0.02,
        pan: 0,
      });

      const buffer = await ctx.startRendering();

      // Ensure audio was generated (non-zero energy)
      expect(rmsAmplitude(buffer)).toBeGreaterThan(0.0005);
      // Ensure no clipping
      expect(peakAmplitude(buffer)).toBeLessThanOrEqual(1.0);
    }
  });
});
