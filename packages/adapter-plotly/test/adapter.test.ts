// @vitest-environment happy-dom
/**
 * Tests for @auragraph/adapter-plotly (AG-33)
 */
import { describe, it, expect } from 'vitest';
import { plotlyAdapter } from '../src/index.js';

function createPlotlyElement(data: unknown[], layout?: unknown): HTMLElement {
  const el = document.createElement('div');
  el.classList.add('js-plotly-plot');
  (el as unknown as Record<string, unknown>)['data'] = data;
  (el as unknown as Record<string, unknown>)['layout'] = layout || {};
  return el;
}

describe('AG-33: Plotly Adapter', () => {
  describe('detect()', () => {
    it('returns false for a plain div', () => {
      const el = document.createElement('div');
      expect(plotlyAdapter.detect(el)).toBe(false);
    });

    it('returns true for element with js-plotly-plot class', () => {
      const el = createPlotlyElement([]);
      expect(plotlyAdapter.detect(el)).toBe(true);
    });

    it('returns true for element with _fullData', () => {
      const el = document.createElement('div');
      (el as unknown as Record<string, unknown>)['_fullData'] = [{ x: [], y: [] }];
      expect(plotlyAdapter.detect(el)).toBe(true);
    });
  });

  describe('extract()', () => {
    it('returns null for non-Plotly element', () => {
      const el = document.createElement('div');
      expect(plotlyAdapter.extract(el)).toBeNull();
    });

    it('extracts a basic line trace', () => {
      const el = createPlotlyElement(
        [{ name: 'Revenue', type: 'scatter', mode: 'lines', x: ['Jan', 'Feb', 'Mar'], y: [100, 200, 150] }],
        { title: { text: 'Monthly Revenue' }, xaxis: { title: { text: 'Month' } }, yaxis: { title: { text: 'Revenue (₹)' } } },
      );

      const result = plotlyAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.title).toBe('Monthly Revenue');
      expect(result!.type).toBe('line');
      expect(result!.xAxis.label).toBe('Month');
      expect(result!.series).toHaveLength(1);
      expect(result!.series[0].name).toBe('Revenue');
      expect(result!.series[0].points).toHaveLength(3);
      expect(result!.series[0].points[1].y).toBe(200);
    });

    it('extracts bar chart', () => {
      const el = createPlotlyElement(
        [{ type: 'bar', x: ['A', 'B', 'C'], y: [10, 20, 30] }],
        {},
      );

      const result = plotlyAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.type).toBe('bar');
    });

    it('preserves null values (IR-1)', () => {
      const el = createPlotlyElement(
        [{ x: [1, 2, 3], y: [10, null, 30] }],
        {},
      );

      const result = plotlyAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series[0].points[1].y).toBeNull();
    });

    it('handles multi-trace charts', () => {
      const el = createPlotlyElement(
        [
          { name: 'Series A', x: [1, 2], y: [10, 20] },
          { name: 'Series B', x: [1, 2], y: [30, 40] },
        ],
        {},
      );

      const result = plotlyAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series).toHaveLength(2);
      expect(result!.series[0].name).toBe('Series A');
      expect(result!.series[1].name).toBe('Series B');
    });

    it('handles string title in layout', () => {
      const el = createPlotlyElement(
        [{ x: [1], y: [1] }],
        { title: 'Simple Title' },
      );

      const result = plotlyAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.title).toBe('Simple Title');
    });

    it('returns null for empty traces', () => {
      const el = createPlotlyElement([], {});
      const result = plotlyAdapter.extract(el);
      expect(result).toBeNull();
    });
  });

  describe('metadata', () => {
    it('has tier B and confidence 0.85', () => {
      expect(plotlyAdapter.tier).toBe('B');
      expect(plotlyAdapter.confidence).toBe(0.85);
      expect(plotlyAdapter.name).toBe('plotly');
    });
  });
});
