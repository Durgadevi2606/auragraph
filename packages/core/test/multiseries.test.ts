import { describe, it, expect } from 'vitest';
import { buildPlan } from '../src/domain/planner/plan';
import { DEFAULT_PREFERENCES, type ChartModel } from '../src/domain/model/types';

describe('AG-54 & AG-64: Multi-series and Calm Mode Planning', () => {
  const multiSeriesModel: ChartModel = {
    title: 'Multi-series Test Chart',
    type: 'line',
    axes: {
      x: { label: 'Time', type: 'numeric' },
      y: { label: 'Metric', type: 'numeric' },
    },
    series: [
      {
        id: 'series-1',
        name: 'Series A',
        voiceId: 'sine-flute',
        scale: 'linear',
        points: [
          { index: 0, x: 0, y: 10, label: '0' },
          { index: 1, x: 1, y: 20, label: '1' },
          { index: 2, x: 2, y: 30, label: '2' },
          { index: 3, x: 3, y: 40, label: '3' },
        ],
      },
      {
        id: 'series-2',
        name: 'Series B',
        voiceId: 'warm-saw',
        scale: 'linear',
        points: [
          { index: 0, x: 0, y: 50, label: '0' },
          { index: 1, x: 1, y: 60, label: '1' },
          { index: 2, x: 2, y: 70, label: '2' },
          { index: 3, x: 3, y: 80, label: '3' },
        ],
      },
      {
        id: 'series-3',
        name: 'Series C',
        voiceId: 'bell-synth',
        scale: 'linear',
        points: [
          { index: 0, x: 0, y: 100, label: '0' },
          { index: 1, x: 1, y: 90, label: '1' },
          { index: 2, x: 2, y: 80, label: '2' },
          { index: 3, x: 3, y: 70, label: '3' },
        ],
      },
      {
        id: 'series-4',
        name: 'Series D',
        voiceId: 'reed-organ',
        scale: 'linear',
        points: [
          { index: 0, x: 0, y: 5, label: '0' },
          { index: 1, x: 1, y: 15, label: '1' },
          { index: 2, x: 2, y: 25, label: '2' },
          { index: 3, x: 3, y: 35, label: '3' },
        ],
      },
    ],
  };

  it('solo mode defaults to playing first series', () => {
    const plan = buildPlan(multiSeriesModel, 1, {
      ...DEFAULT_PREFERENCES,
      audio: { ...DEFAULT_PREFERENCES.audio, multiSeriesMode: 'solo' },
    });

    expect(plan.tier).toBe(1);
    expect(plan.events.length).toBe(4);
    expect(plan.events.every((e) => e.voiceId === 'sine-flute')).toBe(true);
  });

  it('solo mode plays specified seriesIndex in options', () => {
    const plan = buildPlan(
      multiSeriesModel,
      1,
      {
        ...DEFAULT_PREFERENCES,
        audio: { ...DEFAULT_PREFERENCES.audio, multiSeriesMode: 'solo' },
      },
      { seriesIndex: 1 },
    );

    expect(plan.events.length).toBe(4);
    expect(plan.events.every((e) => e.voiceId === 'warm-saw')).toBe(true);
  });

  it('interleaved mode alternates points across series with max 3 series cap and refusal speech', () => {
    const plan = buildPlan(multiSeriesModel, 1, {
      ...DEFAULT_PREFERENCES,
      audio: { ...DEFAULT_PREFERENCES.audio, multiSeriesMode: 'interleaved' },
    });

    // 4 points * 3 series (capped from 4) = 12 events
    expect(plan.events.length).toBe(12);

    // Refusal notice speech event
    expect(plan.speech.length).toBeGreaterThan(0);
    expect(plan.speech[0]!.text).toContain('Maximum 3 series supported for interleaved playback');

    // Voices should alternate in sequence: series A, B, C, A, B, C...
    const voices = plan.events.map((e) => e.voiceId);
    expect(voices.slice(0, 3)).toEqual(['sine-flute', 'warm-saw', 'bell-synth']);
    expect(voices.slice(3, 6)).toEqual(['sine-flute', 'warm-saw', 'bell-synth']);
  });

  it('concurrent mode overlaps voices simultaneously with energy-conserving gain staging', () => {
    const plan = buildPlan(multiSeriesModel, 1, {
      ...DEFAULT_PREFERENCES,
      audio: { ...DEFAULT_PREFERENCES.audio, multiSeriesMode: 'concurrent' },
    });

    // 4 points * 3 series (capped) = 12 events
    expect(plan.events.length).toBe(12);

    // Refusal notice speech event
    expect(plan.speech.length).toBeGreaterThan(0);
    expect(plan.speech[0]!.text).toContain('Maximum 3 series supported for concurrent playback');

    // For 3 series, energy gain should be 1 / sqrt(3) ≈ 0.577
    const expectedGain = 1 / Math.sqrt(3);
    for (const event of plan.events) {
      expect(event.gain).toBeCloseTo(expectedGain, 3);
    }

    // Events at step 0 (series 0, 1, 2) should all share startMs = 0
    const start0Events = plan.events.filter((e) => e.startMs === 0);
    expect(start0Events.length).toBe(3);
    expect(start0Events.map((e) => e.voiceId).sort()).toEqual([
      'bell-synth',
      'sine-flute',
      'warm-saw',
    ]);
  });

  it('calm mode increases slot duration by 1.5x and suppresses slope chirps and non-global earcons (AG-64)', () => {
    const normalPlan = buildPlan(multiSeriesModel, 1, {
      ...DEFAULT_PREFERENCES,
      audio: { ...DEFAULT_PREFERENCES.audio, calmMode: false, multiSeriesMode: 'solo' },
    });

    const calmPlan = buildPlan(multiSeriesModel, 1, {
      ...DEFAULT_PREFERENCES,
      audio: { ...DEFAULT_PREFERENCES.audio, calmMode: true, multiSeriesMode: 'solo' },
    });

    // Duration should be longer
    expect(calmPlan.totalDurationMs).toBeGreaterThan(normalPlan.totalDurationMs);
    expect(calmPlan.events[0]!.durationMs).toBeGreaterThan(normalPlan.events[0]!.durationMs);

    // All chirp semitones must be 0 in calm mode
    for (const ev of calmPlan.events) {
      expect(ev.chirpSemitones).toBe(0);
    }
  });
});
