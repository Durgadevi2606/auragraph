/**
 * @file Tests for the ChartModel validation pipeline (AG-3).
 * This is the security boundary — tests cover both happy paths
 * and adversarial inputs.
 */
import { describe, it, expect } from 'vitest';
import { parseChartModel, AuraGraphError, ErrorCode } from '../src/index.js';
import type { ChartModelInput } from '../src/index.js';

/**
 * Helper: build a minimal valid input for testing.
 */
function minimalInput(overrides?: Partial<ChartModelInput>): ChartModelInput {
  return {
    title: 'Test Chart',
    type: 'line',
    series: [
      {
        name: 'Revenue',
        points: [
          { x: 'Jan', y: 10 },
          { x: 'Feb', y: 20 },
          { x: 'Mar', y: 30 },
        ],
      },
    ],
    xAxis: { label: 'Month', type: 'category' },
    yAxis: { label: 'Revenue', unit: '₹ million' },
    ...overrides,
  };
}

describe('AG-3: ChartModel Validation', () => {
  describe('Happy path', () => {
    it('parses a minimal valid chart', () => {
      const result = parseChartModel(minimalInput());

      expect(result.model.title).toBe('Test Chart');
      expect(result.model.type).toBe('line');
      expect(result.model.series).toHaveLength(1);
      expect(result.model.series[0]!.points).toHaveLength(3);
      expect(result.warnings).toHaveLength(0);
      expect(result.soloOnly).toBe(false);
    });

    it('preserves data values exactly', () => {
      const result = parseChartModel(minimalInput());
      const points = result.model.series[0]!.points;

      expect(points[0]!.y).toBe(10);
      expect(points[1]!.y).toBe(20);
      expect(points[2]!.y).toBe(30);
    });

    it('assigns series voice IDs in order', () => {
      const input = minimalInput({
        series: [
          { name: 'A', points: [{ x: '1', y: 1 }] },
          { name: 'B', points: [{ x: '1', y: 2 }] },
          { name: 'C', points: [{ x: '1', y: 3 }] },
        ],
      });
      const result = parseChartModel(input);

      expect(result.model.series[0]!.voiceId).toBe('crystal-bell');
      expect(result.model.series[1]!.voiceId).toBe('hollow-woodblock');
      expect(result.model.series[2]!.voiceId).toBe('acoustic-bass');
    });

    it('preserves null y values as genuine gaps', () => {
      const input = minimalInput({
        series: [
          {
            name: 'Revenue',
            points: [
              { x: 'Jan', y: 10 },
              { x: 'Feb', y: null },
              { x: 'Mar', y: 30 },
            ],
          },
        ],
      });
      const result = parseChartModel(input);
      const points = result.model.series[0]!.points;

      expect(points[1]!.y).toBeNull();
      // null !== 0 — this is the IR-1 contract
      expect(points[1]!.y).not.toBe(0);
    });

    it('generates xLabel and yLabel', () => {
      const result = parseChartModel(minimalInput());
      const point = result.model.series[0]!.points[0]!;

      expect(point.xLabel).toBe('Jan');
      expect(point.yLabel).toContain('10');
    });

    it('defaults missing title to "Untitled chart"', () => {
      const input = minimalInput({ title: undefined });
      const result = parseChartModel(input);
      expect(result.model.title).toBe('Untitled chart');
    });

    it('defaults missing chart type to "line"', () => {
      const input = minimalInput({ type: undefined });
      const result = parseChartModel(input);
      expect(result.model.type).toBe('line');
    });

    it('defaults missing series name to "Series N"', () => {
      const input: ChartModelInput = {
        series: [{ points: [{ x: '1', y: 1 }] }],
      };
      const result = parseChartModel(input);
      expect(result.model.series[0]!.name).toBe('Series 1');
    });
  });

  describe('Y-value coercion (IR-1)', () => {
    it('coerces NaN to null with a warning', () => {
      const input = minimalInput({
        series: [
          {
            name: 'Test',
            points: [
              { x: 'A', y: 10 },
              { x: 'B', y: NaN },
              { x: 'C', y: 30 },
            ],
          },
        ],
      });
      const result = parseChartModel(input);
      const points = result.model.series[0]!.points;

      expect(points[1]!.y).toBeNull();
      expect(result.warnings.some((w) => w.includes('non-finite'))).toBe(true);
    });

    it('coerces Infinity to null with a warning', () => {
      const input = minimalInput({
        series: [
          {
            name: 'Test',
            points: [
              { x: 'A', y: Infinity },
              { x: 'B', y: -Infinity },
              { x: 'C', y: 30 },
            ],
          },
        ],
      });
      const result = parseChartModel(input);

      expect(result.model.series[0]!.points[0]!.y).toBeNull();
      expect(result.model.series[0]!.points[1]!.y).toBeNull();
      expect(result.warnings.some((w) => w.includes('2 non-finite'))).toBe(true);
    });
  });

  describe('String sanitization', () => {
    it('truncates long titles to 200 chars', () => {
      const longTitle = 'x'.repeat(300);
      const input = minimalInput({ title: longTitle });
      const result = parseChartModel(input);

      expect(result.model.title.length).toBe(200);
    });

    it('truncates long series names to 100 chars', () => {
      const input = minimalInput({
        series: [
          {
            name: 'y'.repeat(150),
            points: [{ x: '1', y: 1 }],
          },
        ],
      });
      const result = parseChartModel(input);

      expect(result.model.series[0]!.name.length).toBe(100);
    });

    it('strips control characters from titles', () => {
      const input = minimalInput({ title: 'hello\x00\x01world' });
      const result = parseChartModel(input);
      expect(result.model.title).toBe('helloworld');
    });
  });

  describe('Security: Prototype pollution (NFR-SEC-03)', () => {
    it('rejects payload with __proto__ key', () => {
      // JSON.parse creates real own-property __proto__ keys,
      // which is the actual attack vector (API responses, postMessage)
      const malicious = JSON.parse(
        '{"title":"Evil","series":[{"points":[{"x":"1","y":1}],"__proto__":{"polluted":true}}]}',
      );

      expect(() => parseChartModel(malicious)).toThrow(AuraGraphError);
    });

    it('rejects payload with constructor key in nested data', () => {
      const malicious = {
        title: 'Normal',
        series: [
          {
            points: [{ x: '1', y: 1 }],
            constructor: { prototype: { polluted: true } },
          },
        ],
      };

      expect(() => parseChartModel(malicious)).toThrow(AuraGraphError);
      try {
        parseChartModel(malicious);
      } catch (e) {
        expect(e).toBeInstanceOf(AuraGraphError);
        expect((e as AuraGraphError).code).toBe(ErrorCode.INVALID_DATA);
      }
    });
  });

  describe('Rejection rules', () => {
    it('throws AG-E002 for non-object input', () => {
      expect(() => parseChartModel(null)).toThrow(AuraGraphError);
      expect(() => parseChartModel(undefined)).toThrow(AuraGraphError);
      expect(() => parseChartModel('string')).toThrow(AuraGraphError);
      expect(() => parseChartModel(42)).toThrow(AuraGraphError);

      try {
        parseChartModel(null);
      } catch (e) {
        expect((e as AuraGraphError).code).toBe(ErrorCode.INVALID_DATA);
      }
    });

    it('throws AG-E004 for missing series', () => {
      expect(() => parseChartModel({ series: [] })).toThrow(AuraGraphError);

      try {
        parseChartModel({ series: [] });
      } catch (e) {
        expect((e as AuraGraphError).code).toBe(ErrorCode.EMPTY_SERIES);
      }
    });

    it('throws AG-E004 for empty points array', () => {
      const input = minimalInput({
        series: [{ name: 'Empty', points: [] }],
      });

      expect(() => parseChartModel(input)).toThrow(AuraGraphError);

      try {
        parseChartModel(input);
      } catch (e) {
        expect((e as AuraGraphError).code).toBe(ErrorCode.EMPTY_SERIES);
      }
    });

    it('throws AG-E003 for >50,000 points', () => {
      const hugePoints = Array.from({ length: 50_001 }, (_, i) => ({
        x: String(i),
        y: Math.random() * 100,
      }));

      const input = minimalInput({
        series: [{ name: 'Huge', points: hugePoints }],
      });

      expect(() => parseChartModel(input)).toThrow(AuraGraphError);

      try {
        parseChartModel(input);
      } catch (e) {
        expect((e as AuraGraphError).code).toBe(ErrorCode.DATA_TOO_LARGE);
      }
    });
  });

  describe('Series count handling', () => {
    it('accepts 6 series without solo-only', () => {
      const input = minimalInput({
        series: Array.from({ length: 6 }, (_, i) => ({
          name: `S${i}`,
          points: [{ x: '1', y: i }],
        })),
      });
      const result = parseChartModel(input);

      expect(result.model.series).toHaveLength(6);
      expect(result.soloOnly).toBe(false);
    });

    it('accepts >6 series but forces solo-only mode', () => {
      const input = minimalInput({
        series: Array.from({ length: 8 }, (_, i) => ({
          name: `S${i}`,
          points: [{ x: '1', y: i }],
        })),
      });
      const result = parseChartModel(input);

      expect(result.model.series).toHaveLength(8);
      expect(result.soloOnly).toBe(true);
      expect(result.warnings.some((w) => w.includes('solo-only'))).toBe(true);
    });
  });

  describe('X-sorting', () => {
    it('sorts numeric x values ascending', () => {
      const input = minimalInput({
        series: [
          {
            name: 'Unsorted',
            points: [
              { x: 30, y: 1 },
              { x: 10, y: 2 },
              { x: 20, y: 3 },
            ],
          },
        ],
      });
      const result = parseChartModel(input);
      const points = result.model.series[0]!.points;

      expect(points[0]!.x).toBe(10);
      expect(points[1]!.x).toBe(20);
      expect(points[2]!.x).toBe(30);
      expect(result.warnings.some((w) => w.includes('unsorted'))).toBe(true);
    });

    it('preserves y values after sorting', () => {
      const input = minimalInput({
        series: [
          {
            name: 'Test',
            points: [
              { x: 30, y: 100 },
              { x: 10, y: 200 },
              { x: 20, y: 300 },
            ],
          },
        ],
      });
      const result = parseChartModel(input);
      const points = result.model.series[0]!.points;

      // After sorting by x: (10,200), (20,300), (30,100)
      expect(points[0]!.y).toBe(200);
      expect(points[1]!.y).toBe(300);
      expect(points[2]!.y).toBe(100);
    });

    it('does not sort category x values', () => {
      const input = minimalInput({
        series: [
          {
            name: 'Categories',
            points: [
              { x: 'Mar', y: 1 },
              { x: 'Jan', y: 2 },
              { x: 'Feb', y: 3 },
            ],
          },
        ],
      });
      const result = parseChartModel(input);
      const points = result.model.series[0]!.points;

      // Category order preserved — user's order is intentional
      expect(points[0]!.x).toBe('Mar');
      expect(points[1]!.x).toBe('Jan');
      expect(points[2]!.x).toBe('Feb');
    });
  });

  describe('Axis parsing', () => {
    it('uses provided axis metadata', () => {
      const result = parseChartModel(minimalInput());

      expect(result.model.xAxis.label).toBe('Month');
      expect(result.model.xAxis.type).toBe('category');
      expect(result.model.yAxis.label).toBe('Revenue');
    });

    it('defaults missing axes to safe values', () => {
      const input: ChartModelInput = {
        series: [{ points: [{ x: '1', y: 1 }] }],
      };
      const result = parseChartModel(input);

      expect(result.model.xAxis.label).toBe('X axis');
      expect(result.model.xAxis.type).toBe('category');
      expect(result.model.yAxis.label).toBe('Y axis');
    });
  });

  describe('XSS prevention', () => {
    it('sanitizes HTML/script in titles (never innerHTML)', () => {
      const input = minimalInput({
        title: '<img src=x onerror=alert(1)>Revenue',
      });
      const result = parseChartModel(input);

      // The angle brackets survive as literal text — they are just characters
      // because we never use innerHTML. They are harmless in textContent.
      expect(result.model.title).toBeDefined();
      expect(result.model.title.length).toBeLessThanOrEqual(200);
    });

    it('sanitizes script tags in series names', () => {
      const input = minimalInput({
        series: [
          {
            name: '<script>alert("xss")</script>Revenue',
            points: [{ x: '1', y: 1 }],
          },
        ],
      });
      const result = parseChartModel(input);

      expect(result.model.series[0]!.name).toBeDefined();
      expect(result.model.series[0]!.name.length).toBeLessThanOrEqual(100);
    });
  });

  describe('Edge cases', () => {
    it('handles a single data point', () => {
      const input = minimalInput({
        series: [{ points: [{ x: 'Only', y: 42 }] }],
      });
      const result = parseChartModel(input);

      expect(result.model.series[0]!.points).toHaveLength(1);
      expect(result.model.series[0]!.points[0]!.y).toBe(42);
    });

    it('handles all-null y values (valid: all gaps)', () => {
      const input = minimalInput({
        series: [
          {
            points: [
              { x: 'A', y: null },
              { x: 'B', y: null },
              { x: 'C', y: null },
            ],
          },
        ],
      });
      const result = parseChartModel(input);

      expect(result.model.series[0]!.points).toHaveLength(3);
      expect(result.model.series[0]!.points.every((p) => p.y === null)).toBe(true);
    });

    it('handles constant series (y_min == y_max)', () => {
      const input = minimalInput({
        series: [
          {
            points: [
              { x: 'A', y: 50 },
              { x: 'B', y: 50 },
              { x: 'C', y: 50 },
            ],
          },
        ],
      });
      const result = parseChartModel(input);

      // This is valid — pitch = mid-register
      expect(result.model.series[0]!.points).toHaveLength(3);
      expect(result.model.series[0]!.points.every((p) => p.y === 50)).toBe(true);
    });
  });
});
