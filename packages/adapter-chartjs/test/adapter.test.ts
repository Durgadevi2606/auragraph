// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { chartjsAdapter, chartjs } from '../src/index.js';

describe('@auragraph/adapter-chartjs (AG-22)', () => {
  it('implements DataSourceAdapter contract attributes', () => {
    expect(chartjsAdapter.name).toBe('chartjs');
    expect(chartjsAdapter.tier).toBe('A');
    expect(chartjsAdapter.confidence).toBe(0.95);
    expect(chartjs).toBe(chartjsAdapter);
  });

  describe('detect()', () => {
    it('returns false for non-canvas elements', () => {
      const div = document.createElement('div');
      expect(chartjsAdapter.detect(div)).toBe(false);
    });

    it('returns false for plain canvas without chart instance', () => {
      const canvas = document.createElement('canvas');
      expect(chartjsAdapter.detect(canvas)).toBe(false);
    });

    it('returns true when canvas has $chartjs property', () => {
      const canvas = document.createElement('canvas');
      (canvas as unknown as Record<string, unknown>)['$chartjs'] = {
        data: { datasets: [] },
      };
      expect(chartjsAdapter.detect(canvas)).toBe(true);
    });

    it('returns true when canvas has _chart property', () => {
      const canvas = document.createElement('canvas');
      (canvas as unknown as Record<string, unknown>)['_chart'] = {
        data: { datasets: [] },
      };
      expect(chartjsAdapter.detect(canvas)).toBe(true);
    });

    it('never throws even if element properties throw or are unexpected', () => {
      const badObj = {} as HTMLElement;
      expect(() => chartjsAdapter.detect(badObj)).not.toThrow();
    });
  });

  describe('extract()', () => {
    it('returns null if no chart instance is detected', () => {
      const canvas = document.createElement('canvas');
      expect(chartjsAdapter.extract(canvas)).toBeNull();
    });

    it('extracts single-series line chart with authentic null preservation (IR-1)', () => {
      const canvas = document.createElement('canvas');
      (canvas as unknown as Record<string, unknown>)['$chartjs'] = {
        type: 'line',
        options: {
          plugins: {
            title: { text: 'Monthly Production' },
          },
          scales: {
            x: { title: { text: 'Month' }, type: 'category' },
            y: { title: { text: 'Units (thousands)' } },
          },
        },
        data: {
          labels: ['Jan', 'Feb', 'Mar', 'Apr'],
          datasets: [
            {
              label: 'Production',
              data: [42, 51, null, 88],
            },
          ],
        },
      };

      const extracted = chartjsAdapter.extract(canvas);
      expect(extracted).not.toBeNull();
      expect(extracted?.title).toBe('Monthly Production');
      expect(extracted?.type).toBe('line');
      expect(extracted?.xAxis.label).toBe('Month');
      expect(extracted?.yAxis.label).toBe('Units (thousands)');
      expect(extracted?.yAxis.unit).toBe('thousands');
      expect(extracted?.series).toHaveLength(1);

      const series = extracted?.series[0];
      expect(series?.name).toBe('Production');
      expect(series?.points).toEqual([
        { x: 'Jan', y: 42 },
        { x: 'Feb', y: 51 },
        { x: 'Mar', y: null }, // Genuine data gap never coerced to 0!
        { x: 'Apr', y: 88 },
      ]);
    });

    it('extracts multi-series bar chart', () => {
      const canvas = document.createElement('canvas');
      (canvas as unknown as Record<string, unknown>)['_chart'] = {
        type: 'bar',
        options: {
          plugins: {
            title: { text: ['Quarterly', 'Performance'] },
          },
          scales: {
            x: { title: { text: 'Quarter' } },
            y: { title: { text: 'Revenue (INR Cr)' } },
          },
        },
        data: {
          labels: ['Q1', 'Q2', 'Q3', 'Q4'],
          datasets: [
            { label: 'Domestic', data: [100, 120, 110, 140] },
            { label: 'Exports', data: [50, 60, null, 75] },
          ],
        },
      };

      const extracted = chartjsAdapter.extract(canvas);
      expect(extracted).not.toBeNull();
      expect(extracted?.title).toBe('Quarterly Performance');
      expect(extracted?.type).toBe('bar');
      expect(extracted?.series).toHaveLength(2);
      expect(extracted?.series[0]?.name).toBe('Domestic');
      expect(extracted?.series[1]?.name).toBe('Exports');
      expect(extracted?.series[1]?.points[2]?.y).toBeNull();
    });

    it('handles object-based point data [{x, y}]', () => {
      const canvas = document.createElement('canvas');
      (canvas as unknown as Record<string, unknown>)['$chartjs'] = {
        type: 'line',
        data: {
          datasets: [
            {
              label: 'Sensor',
              data: [
                { x: '00:00', y: 22.5 },
                { x: '01:00', y: null },
                { x: '02:00', y: 24.1 },
              ],
            },
          ],
        },
      };

      const extracted = chartjsAdapter.extract(canvas);
      expect(extracted).not.toBeNull();
      expect(extracted?.series[0]?.points).toEqual([
        { x: '00:00', y: 22.5 },
        { x: '01:00', y: null },
        { x: '02:00', y: 24.1 },
      ]);
    });
  });

  describe('watch()', () => {
    it('returns an unwatch function that does not throw', () => {
      const canvas = document.createElement('canvas');
      const unwatch = chartjsAdapter.watch?.(canvas, () => {});
      expect(typeof unwatch).toBe('function');
      expect(() => unwatch?.()).not.toThrow();
    });
  });
});
