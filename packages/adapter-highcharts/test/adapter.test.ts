// @vitest-environment happy-dom
/**
 * Tests for @auragraph/adapter-highcharts (AG-31)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { highchartsAdapter } from '../src/index.js';

// Use the happy-dom window for Highcharts global
const mockWindow = window as unknown as Record<string, unknown>;

function createMockElement(options?: {
  className?: string;
  hasHighchartsContainer?: boolean;
}): HTMLElement {
  const el = document.createElement('div');
  if (options?.className) el.className = options.className;
  if (options?.hasHighchartsContainer) {
    const container = document.createElement('div');
    container.className = 'highcharts-container';
    el.appendChild(container);
  }
  return el;
}

describe('AG-31: Highcharts Adapter', () => {
  beforeEach(() => {
    delete mockWindow['Highcharts'];
  });

  describe('detect()', () => {
    it('returns false for a plain div', () => {
      const el = document.createElement('div');
      expect(highchartsAdapter.detect(el)).toBe(false);
    });

    it('returns true when Highcharts.charts has a matching chart', () => {
      const el = document.createElement('div');
      const chart = { container: el, series: [] };
      mockWindow['Highcharts'] = { charts: [chart] };
      expect(highchartsAdapter.detect(el)).toBe(true);
    });

    it('returns true when element contains .highcharts-container and chart matches via renderTo', () => {
      const el = createMockElement({ hasHighchartsContainer: true });
      const chart = { renderTo: el, series: [] };
      mockWindow['Highcharts'] = { charts: [chart] };
      expect(highchartsAdapter.detect(el)).toBe(true);
    });
  });

  describe('extract()', () => {
    it('returns null for an element with no Highcharts instance', () => {
      const el = document.createElement('div');
      expect(highchartsAdapter.extract(el)).toBeNull();
    });

    it('extracts a basic line chart', () => {
      const el = document.createElement('div');
      const chart = {
        container: el,
        title: { textStr: 'Monthly Revenue' },
        options: { chart: { type: 'line' } },
        series: [
          {
            name: 'Revenue',
            data: [
              { x: 0, y: 100, name: 'Jan' },
              { x: 1, y: 200, name: 'Feb' },
              { x: 2, y: null, name: 'Mar' },
              { x: 3, y: 150, name: 'Apr' },
            ],
          },
        ],
        xAxis: [{ categories: ['Jan', 'Feb', 'Mar', 'Apr'], options: { title: { text: 'Month' } } }],
        yAxis: [{ options: { title: { text: 'Revenue (₹ million)' } } }],
      };
      mockWindow['Highcharts'] = { charts: [chart] };

      const result = highchartsAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.title).toBe('Monthly Revenue');
      expect(result!.type).toBe('line');
      expect(result!.series).toHaveLength(1);
      expect(result!.series[0].name).toBe('Revenue');
      expect(result!.series[0].points).toHaveLength(4);
      expect(result!.series[0].points[0].y).toBe(100);
      expect(result!.series[0].points[2].y).toBeNull(); // null gap preserved
    });

    it('extracts multi-series chart', () => {
      const el = document.createElement('div');
      const chart = {
        container: el,
        title: { textStr: 'Multi-series' },
        options: { chart: { type: 'line' } },
        series: [
          { name: 'Series A', data: [{ y: 10 }, { y: 20 }] },
          { name: 'Series B', data: [{ y: 30 }, { y: 40 }] },
        ],
        xAxis: [{ categories: ['Q1', 'Q2'], options: {} }],
        yAxis: [{ options: {} }],
      };
      mockWindow['Highcharts'] = { charts: [chart] };

      const result = highchartsAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series).toHaveLength(2);
      expect(result!.series[0].name).toBe('Series A');
      expect(result!.series[1].name).toBe('Series B');
    });

    it('extracts bar chart from column type', () => {
      const el = document.createElement('div');
      const chart = {
        container: el,
        title: { textStr: 'Bar Chart' },
        options: { chart: { type: 'column' } },
        series: [{ name: 'Values', data: [{ y: 5 }, { y: 10 }, { y: 15 }] }],
        xAxis: [{ options: {} }],
        yAxis: [{ options: {} }],
      };
      mockWindow['Highcharts'] = { charts: [chart] };

      const result = highchartsAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.type).toBe('bar');
    });

    it('handles xData/yData fallback arrays', () => {
      const el = document.createElement('div');
      const chart = {
        container: el,
        title: { textStr: 'xData/yData Chart' },
        options: { chart: { type: 'line' } },
        series: [
          { name: 'Series 1', xData: [0, 1, 2], yData: [10, 20, 30] },
        ],
        xAxis: [{ options: {} }],
        yAxis: [{ options: {} }],
      };
      mockWindow['Highcharts'] = { charts: [chart] };

      const result = highchartsAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series[0].points).toHaveLength(3);
      expect(result!.series[0].points[1].y).toBe(20);
    });

    it('coerces Infinity and NaN to null (IR-1)', () => {
      const el = document.createElement('div');
      const chart = {
        container: el,
        title: { textStr: 'Edge cases' },
        options: { chart: { type: 'line' } },
        series: [
          {
            name: 'Test',
            data: [
              { y: Infinity },
              { y: NaN },
              { y: 42 },
            ],
          },
        ],
        xAxis: [{ options: {} }],
        yAxis: [{ options: {} }],
      };
      mockWindow['Highcharts'] = { charts: [chart] };

      const result = highchartsAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series[0].points[0].y).toBeNull();
      expect(result!.series[0].points[1].y).toBeNull();
      expect(result!.series[0].points[2].y).toBe(42);
    });
  });

  describe('metadata', () => {
    it('has tier B and confidence 0.90', () => {
      expect(highchartsAdapter.tier).toBe('B');
      expect(highchartsAdapter.confidence).toBe(0.90);
      expect(highchartsAdapter.name).toBe('highcharts');
    });
  });
});
