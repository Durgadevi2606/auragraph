import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import type { DataPoint, Series } from '../src/domain/model/types';
import {
  analyzeModel,
  computeStats,
  detectLandmarks,
  lttb,
} from '../src/domain/analysis';

function makeSeries(values: readonly (number | null)[], id = 's1'): Series {
  const points: DataPoint[] = values.map((y, index) => ({
    index,
    x: `Point ${index}`,
    y,
    xLabel: `Point ${index}`,
    yLabel: y !== null ? String(y) : 'no data',
    isEstimated: false,
  }));

  return {
    id,
    name: 'Test Series',
    points,
    voiceId: 'crystal-bell',
    scale: 'linear',
    visible: true,
  };
}

describe('AG-6 & AG-7 & AG-9: Domain Analysis', () => {
  // ── AG-7: Series Statistics ──
  describe('computeStats', () => {
    it('handles empty series', () => {
      const s = makeSeries([]);
      const stats = computeStats(s);
      expect(stats.min).toBe(0);
      expect(stats.max).toBe(0);
      expect(stats.mean).toBe(0);
      expect(stats.median).toBe(0);
      expect(stats.nullCount).toBe(0);
      expect(stats.trend).toBe('flat');
    });

    it('handles series with only null values', () => {
      const s = makeSeries([null, null, null]);
      const stats = computeStats(s);
      expect(stats.nullCount).toBe(3);
      expect(stats.min).toBe(0);
      expect(stats.max).toBe(0);
      expect(stats.trend).toBe('flat');
    });

    it('handles single-point series', () => {
      const s = makeSeries([42]);
      const stats = computeStats(s);
      expect(stats.min).toBe(42);
      expect(stats.max).toBe(42);
      expect(stats.mean).toBe(42);
      expect(stats.median).toBe(42);
      expect(stats.stdDev).toBe(0);
      expect(stats.iqr).toBe(0);
      expect(stats.nullCount).toBe(0);
      expect(stats.trend).toBe('flat');
    });

    it('computes accurate descriptive statistics for known data', () => {
      // 10, 20, 30, 40, 50
      const s = makeSeries([10, 20, 30, 40, 50]);
      const stats = computeStats(s);
      expect(stats.min).toBe(10);
      expect(stats.max).toBe(50);
      expect(stats.mean).toBe(30);
      expect(stats.median).toBe(30);
      expect(stats.iqr).toBe(20); // Q1=20, Q3=40 -> 20
      expect(stats.nullCount).toBe(0);
      expect(stats.trend).toBe('rising');
    });

    it('detects falling trend', () => {
      const s = makeSeries([100, 80, 60, 40, 20]);
      const stats = computeStats(s);
      expect(stats.trend).toBe('falling');
    });

    it('detects flat trend for constant or near-constant series', () => {
      const s = makeSeries([50, 50, 50, 50, 50]);
      const stats = computeStats(s);
      expect(stats.trend).toBe('flat');
      expect(stats.volatility).toBe(0);
    });

    it('detects volatile trend for oscillating series', () => {
      const s = makeSeries([10, 95, 12, 90, 8, 98, 15, 92]);
      const stats = computeStats(s);
      expect(stats.trend).toBe('volatile');
      expect(stats.volatility).toBeGreaterThan(0.5);
    });

    it('correctly tallies nullCount and skips nulls in calculations', () => {
      const s = makeSeries([10, null, 30, null, 50]);
      const stats = computeStats(s);
      expect(stats.nullCount).toBe(2);
      expect(stats.min).toBe(10);
      expect(stats.max).toBe(50);
      expect(stats.mean).toBe(30);
    });
  });

  // ── AG-6: Landmark Detection ──
  describe('detectLandmarks', () => {
    it('detects global max and global min with proper earcons', () => {
      const s = makeSeries([20, 85, 10, 45]);
      const landmarks = detectLandmarks(s);

      const gMax = landmarks.find((l) => l.type === 'global-max');
      const gMin = landmarks.find((l) => l.type === 'global-min');

      expect(gMax).toBeDefined();
      expect(gMax!.pointIndex).toBe(1);
      expect(gMax!.earconId).toBe('bell-flourish');
      expect(gMax!.prominence).toBe(1.0);

      expect(gMin).toBeDefined();
      expect(gMin!.pointIndex).toBe(2);
      expect(gMin!.earconId).toBe('bass-drop');
      expect(gMin!.prominence).toBe(1.0);
    });

    it('detects local peak and trough filtered by prominence', () => {
      // Range = 100.
      // Point 2 (60) is local peak (prominence = (60 - 20) / 100 = 0.4 > 0.05)
      // Point 4 (15) is local trough (prominence = (30 - 15) / 100 = 0.15 > 0.05)
      const s = makeSeries([10, 20, 60, 25, 15, 30, 100]);
      const landmarks = detectLandmarks(s);

      const localMax = landmarks.find((l) => l.type === 'local-max');
      expect(localMax).toBeDefined();
      expect(localMax!.pointIndex).toBe(2);
      expect(localMax!.earconId).toBe('single-bell-ping');

      const localMin = landmarks.find((l) => l.type === 'local-min');
      expect(localMin).toBeDefined();
      expect(localMin!.pointIndex).toBe(4);
      expect(localMin!.earconId).toBe('single-low-thud');
    });

    it('filters out tiny noise ripples below 5% prominence threshold', () => {
      // Range = 100. Tiny ripple at point 2: 50 -> 51 -> 50.
      // Prominence is (51 - 50) / 100 = 0.01 < 0.05 -> should NOT be local-max
      const s = makeSeries([0, 50, 51, 50, 100]);
      const landmarks = detectLandmarks(s);

      const localMax = landmarks.find((l) => l.type === 'local-max');
      expect(localMax).toBeUndefined();
    });

    it('detects zero/baseline crossings with noise-tick earcon', () => {
      const s = makeSeries([-10, -5, 15, 20]);
      const landmarks = detectLandmarks(s);

      const zeroCross = landmarks.find((l) => l.type === 'zero-cross');
      expect(zeroCross).toBeDefined();
      expect(zeroCross!.pointIndex).toBe(2);
      expect(zeroCross!.earconId).toBe('noise-tick');
    });

    it('detects data gaps with noise-hiss earcon', () => {
      const s = makeSeries([10, 20, null, 40]);
      const landmarks = detectLandmarks(s);

      const gap = landmarks.find((l) => l.type === 'gap');
      expect(gap).toBeDefined();
      expect(gap!.pointIndex).toBe(2);
      expect(gap!.earconId).toBe('noise-hiss');
    });

    it('caps landmarks at maxLandmarks (default 12) ordered by X index', () => {
      // Create noisy 40-point series
      const values: number[] = [];
      for (let i = 0; i < 40; i++) {
        values.push((i % 2 === 0 ? 20 : 80) + (i % 3));
      }
      const s = makeSeries(values);
      const landmarks = detectLandmarks(s, undefined, 12);

      expect(landmarks.length).toBeLessThanOrEqual(12);

      // Verify sorted in X order (chronological)
      for (let i = 1; i < landmarks.length; i++) {
        expect(landmarks[i]!.pointIndex).toBeGreaterThan(landmarks[i - 1]!.pointIndex);
      }
    });
  });

  // ── AG-9: LTTB Decimation with Forced Landmarks ──
  describe('lttb (Largest-Triangle-Three-Buckets)', () => {
    it('returns original points if count <= threshold', () => {
      const s = makeSeries([10, 20, 30, 40, 50]);
      const decimated = lttb(s.points, 10);
      expect(decimated).toEqual(s.points);
    });

    it('downsamples points while preserving first and last points', () => {
      const values = Array.from({ length: 100 }, (_, i) => Math.sin(i / 10) * 50 + 50);
      const s = makeSeries(values);
      const decimated = lttb(s.points, 20);

      expect(decimated[0]!.index).toBe(0);
      expect(decimated[decimated.length - 1]!.index).toBe(99);
      expect(decimated.length).toBeLessThanOrEqual(25);
    });

    it('strictly preserves all forced landmark indices (AG-REV-001 §C-4)', () => {
      const values = Array.from({ length: 100 }, (_, i) => i);
      // Insert special spikes
      values[37] = 999;
      values[73] = -999;

      const s = makeSeries(values);
      const forced = new Set([37, 73]);

      const decimated = lttb(s.points, 15, forced);
      const indices = new Set(decimated.map((p) => p.index));

      expect(indices.has(37)).toBe(true);
      expect(indices.has(73)).toBe(true);
    });
  });

  // ── analyzeModel Coordinator ──
  describe('analyzeModel', () => {
    it('analyzes ChartModel and returns stats and landmarks', () => {
      const s1 = makeSeries([10, 50, 90], 'revenue');
      const s2 = makeSeries([30, 20, 10], 'cost');

      const model = {
        title: 'Financials',
        type: 'line' as const,
        series: [s1, s2],
        xAxis: { label: 'Qtr', type: 'category' as const },
        yAxis: { label: 'USD', type: 'linear' as const },
        locale: 'en-US',
      };

      const analysis = analyzeModel(model);
      expect(analysis.stats.has('revenue')).toBe(true);
      expect(analysis.stats.has('cost')).toBe(true);
      expect(analysis.stats.get('revenue')!.max).toBe(90);
      expect(analysis.stats.get('cost')!.min).toBe(10);
      expect(analysis.landmarks.length).toBeGreaterThan(0);
    });
  });

  // ── Fast-check Property Tests ──
  describe('Property Tests (AG-QA-012 §3.2)', () => {
    it('Landmark preservation: ∀ dataset, ∀ decimation ⟹ every landmark index survives', () => {
      fc.assert(
        fc.property(
          fc.array(fc.double({ min: -1000, max: 1000, noNaN: true }), {
            minLength: 20,
            maxLength: 100,
          }),
          fc.integer({ min: 5, max: 15 }),
          fc.array(fc.integer({ min: 0, max: 19 }), { minLength: 1, maxLength: 5 }),
          (values, threshold, rawForced) => {
            const s = makeSeries(values);
            // Limit forced indices to valid range within values
            const forced = new Set(
              rawForced.map((idx) => idx % values.length)
            );

            const decimated = lttb(s.points, threshold, forced);
            const survivingIndices = new Set(decimated.map((p) => p.index));

            for (const forcedIdx of forced) {
              expect(survivingIndices.has(forcedIdx)).toBe(true);
            }
          }
        ),
        { numRuns: 200 }
      );
    });

    it('Stats invariants: min <= mean <= max, min <= median <= max, stdDev >= 0', () => {
      fc.assert(
        fc.property(
          fc.array(fc.double({ min: -1e6, max: 1e6, noNaN: true }), {
            minLength: 2,
            maxLength: 50,
          }),
          (values) => {
            const s = makeSeries(values);
            const stats = computeStats(s);

            expect(stats.min).toBeLessThanOrEqual(stats.max);
            expect(stats.mean).toBeGreaterThanOrEqual(stats.min - 1e-4);
            expect(stats.mean).toBeLessThanOrEqual(stats.max + 1e-4);
            expect(stats.median).toBeGreaterThanOrEqual(stats.min - 1e-4);
            expect(stats.median).toBeLessThanOrEqual(stats.max + 1e-4);
            expect(stats.stdDev).toBeGreaterThanOrEqual(0);
            expect(stats.iqr).toBeGreaterThanOrEqual(0);
            expect(stats.volatility).toBeGreaterThanOrEqual(0);
            expect(stats.volatility).toBeLessThanOrEqual(1);
          }
        ),
        { numRuns: 300 }
      );
    });
  });
});
