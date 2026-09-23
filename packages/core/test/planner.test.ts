import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import type { ChartModel, DataPoint } from '../src/domain/model/types';
import { DEFAULT_PREFERENCES } from '../src/domain/model/types';
import { buildPlan } from '../src/domain/planner';

function createTestModel(values: readonly (number | null)[], title = 'Test Chart'): ChartModel {
  const points: DataPoint[] = values.map((y, index) => ({
    index,
    x: `2025-${String(index + 1).padStart(2, '0')}`,
    y,
    xLabel: `Month ${index + 1}`,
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

describe('AG-8: Sonification Plan Builder', () => {
  // ── Tier 0: Context Preamble ──
  describe('Tier 0: Context Preamble', () => {
    it('produces a plan with single preamble speech event', () => {
      const model = createTestModel([10, 20, 30, null, 50], 'Monthly Revenue');
      const plan = buildPlan(model, 0, DEFAULT_PREFERENCES);

      expect(plan.tier).toBe(0);
      expect(plan.events).toHaveLength(0);
      expect(plan.speech).toHaveLength(1);

      const preamble = plan.speech[0]!.text;
      expect(preamble).toContain('Line chart');
      expect(preamble).toContain('1 series: Series A');
      expect(preamble).toContain('5 points');
      expect(preamble).toContain('10 to 50 units');
      expect(preamble).toContain('1 missing value');
      expect(preamble).toContain('Press Space for overview');
    });
  });

  // ── Tier 1: Overview ──
  describe('Tier 1: Overview', () => {
    it('schedules events monotonically in time (events[i].startMs <= events[i+1].startMs)', () => {
      const model = createTestModel([12, 45, 67, 89, 23, 56]);
      const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);

      expect(plan.tier).toBe(1);
      expect(plan.events.length).toBe(6);

      for (let i = 1; i < plan.events.length; i++) {
        expect(plan.events[i]!.startMs).toBeGreaterThanOrEqual(plan.events[i - 1]!.startMs);
      }
    });

    it('marks global max with bell-flourish earcon overlay', () => {
      // Index 2 (100) is global maximum
      const model = createTestModel([10, 40, 100, 30, 20]);
      const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);

      const maxEvent = plan.events.find((e) => e.sourcePointIndex === 2);
      expect(maxEvent).toBeDefined();
      expect(maxEvent!.earconId).toBe('bell-flourish');
    });

    it('marks global min with bass-drop earcon overlay', () => {
      // Index 3 (5) is global minimum
      const model = createTestModel([50, 40, 30, 5, 20]);
      const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);

      const minEvent = plan.events.find((e) => e.sourcePointIndex === 3);
      expect(minEvent).toBeDefined();
      expect(minEvent!.earconId).toBe('bass-drop');
    });

    it('handles null points with unpitched noise-hiss earcon and null frequency', () => {
      // Index 2 is null gap
      const model = createTestModel([10, 20, null, 40, 50]);
      const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);

      const gapEvent = plan.events.find((e) => e.sourcePointIndex === 2);
      expect(gapEvent).toBeDefined();
      expect(gapEvent!.frequency).toBeNull();
      expect(gapEvent!.earconId).toBe('noise-hiss');
      expect(gapEvent!.gain).toBeCloseTo(0.1, 2);
    });

    it('applies slope chirps for rising and falling segments', () => {
      // 10 -> 80 is large rise, 80 -> 20 is large fall
      const model = createTestModel([10, 80, 20]);
      const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);

      expect(plan.events[1]!.chirpSemitones).toBeGreaterThan(0);
      expect(plan.events[2]!.chirpSemitones).toBeLessThan(0);
    });

    it('applies quartile position speech anchors when enabled', () => {
      const values = Array.from({ length: 20 }, (_, i) => i * 5);
      const model = createTestModel(values);
      const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);

      expect(plan.speech.length).toBeGreaterThanOrEqual(3);
      const texts = plan.speech.map((s) => s.text);
      expect(texts).toContain('quarter');
      expect(texts).toContain('halfway');
      expect(texts).toContain('three-quarters');
    });
  });

  // ── Tier 2: Landmark Digest ──
  describe('Tier 2: Landmark Digest', () => {
    it('plays only detected landmarks in X chronological order', () => {
      // Peaks at index 2 (80) and index 5 (90)
      const model = createTestModel([10, 30, 80, 20, 40, 90, 15]);
      const plan = buildPlan(model, 2, DEFAULT_PREFERENCES);

      expect(plan.tier).toBe(2);
      expect(plan.events.length).toBeGreaterThan(0);
      expect(plan.events.length).toBeLessThanOrEqual(7);

      // Verify speech accompanies each landmark event
      expect(plan.speech.length).toBe(plan.events.length);
      for (let i = 0; i < plan.events.length; i++) {
        expect(plan.speech[i]!.startMs).toBe(plan.events[i]!.startMs);
        expect(plan.events[i]!.earconId).not.toBeNull();
      }
    });

    it('scales pitch according to actual data range instead of hardcoded 0-100 (BUG-2)', () => {
      const model = createTestModel([1000, 3000, 5000, 2000, 1000]);
      const plan = buildPlan(model, 2, DEFAULT_PREFERENCES);
      const peakEvent = plan.events.find((e) => e.sourcePointIndex === 2);
      expect(peakEvent).toBeDefined();
      expect(peakEvent!.frequency).toBeGreaterThan(400);
    });
  });

  // ── Tier 3: Point Inspector ──
  describe('Tier 3: Point Inspector', () => {
    it('produces single point event with X-First speech announcement', () => {
      const model = createTestModel([10, 25, 50, 75, 100]);
      const plan = buildPlan(model, 3, DEFAULT_PREFERENCES, { pointIndex: 2 });

      expect(plan.tier).toBe(3);
      expect(plan.events).toHaveLength(1);
      expect(plan.speech).toHaveLength(1);

      const event = plan.events[0]!;
      expect(event.sourcePointIndex).toBe(2);
      expect(event.frequency).toBeGreaterThan(0);

      const speech = plan.speech[0]!;
      // X-First: "Month 3, 50 units"
      expect(speech.text).toBe('Month 3, 50 units');
    });

    it('handles gap points in inspector with "no data" and null frequency', () => {
      const model = createTestModel([10, null, 30]);
      const plan = buildPlan(model, 3, DEFAULT_PREFERENCES, { pointIndex: 1 });

      const event = plan.events[0]!;
      expect(event.frequency).toBeNull();
      expect(event.earconId).toBe('noise-hiss');

      const speech = plan.speech[0]!;
      expect(speech.text).toContain('no data');
    });
  });

  // ── Golden Plan Snapshots & Determinism ──
  describe('Determinism & Snapshot Reproducibility (AG-QA-012 §3.2)', () => {
    it('produces byte-identical plan JSON for identical inputs', () => {
      const model = createTestModel([20, 85, 10, 45, 90, 30], 'Deterministic Chart');

      const plan1 = buildPlan(model, 1, DEFAULT_PREFERENCES);
      const plan2 = buildPlan(model, 1, DEFAULT_PREFERENCES);

      const json1 = JSON.stringify(plan1);
      const json2 = JSON.stringify(plan2);

      expect(json1).toBe(json2);
    });

    it('preserves data traceability (every sourcePointIndex maps to real point)', () => {
      const values = [15, 30, 45, 60, 75, 90];
      const model = createTestModel(values);
      const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);

      for (const event of plan.events) {
        if (event.sourcePointIndex !== null) {
          expect(event.sourcePointIndex).toBeGreaterThanOrEqual(0);
          expect(event.sourcePointIndex).toBeLessThan(values.length);
          const originalPoint = model.series[0]!.points[event.sourcePointIndex];
          expect(originalPoint).toBeDefined();
        }
      }
    });
  });

  // ── Fast-check Property Tests ──
  describe('Property Tests (AG-QA-012 §3.2)', () => {
    it('Pitch monotonicity in planned events: higher values never produce lower frequencies', () => {
      fc.assert(
        fc.property(
          fc.array(fc.double({ min: -1000, max: 1000, noNaN: true }), {
            minLength: 4,
            maxLength: 30,
          }),
          (values) => {
            const model = createTestModel(values);
            const plan = buildPlan(model, 1, DEFAULT_PREFERENCES);

            const pitchedEvents = plan.events.filter(
              (e) => e.sourcePointIndex !== null && e.frequency !== null,
            );

            // Check all pairs: if v_i > v_j, freq_i >= freq_j
            for (let i = 0; i < pitchedEvents.length; i++) {
              for (let j = i + 1; j < pitchedEvents.length; j++) {
                const e1 = pitchedEvents[i]!;
                const e2 = pitchedEvents[j]!;
                const v1 = values[e1.sourcePointIndex!]!;
                const v2 = values[e2.sourcePointIndex!]!;

                if (v1 > v2) {
                  expect(e1.frequency!).toBeGreaterThanOrEqual(e2.frequency! - 1e-4);
                } else if (v1 < v2) {
                  expect(e1.frequency!).toBeLessThanOrEqual(e2.frequency! + 1e-4);
                }
              }
            }
          },
        ),
        { numRuns: 150 },
      );
    });
  });
});
