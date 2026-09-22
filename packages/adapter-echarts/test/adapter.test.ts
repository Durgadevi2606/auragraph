// @vitest-environment happy-dom
/**
 * Tests for @auragraph/adapter-echarts (AG-32)
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { echartsAdapter } from '../src/index.js';

const mockWindow = globalThis as unknown as Record<string, unknown>;

describe('AG-32: ECharts Adapter', () => {
  beforeEach(() => {
    delete mockWindow['echarts'];
  });

  describe('detect()', () => {
    it('returns false for a plain div', () => {
      const el = document.createElement('div');
      expect(echartsAdapter.detect(el)).toBe(false);
    });

    it('returns true when echarts.getInstanceByDom returns a chart', () => {
      const el = document.createElement('div');
      const chart = {
        getOption: () => ({
          series: [{ data: [1, 2, 3] }],
        }),
      };
      mockWindow['echarts'] = { getInstanceByDom: (target: HTMLElement) => (target === el ? chart : null) };
      expect(echartsAdapter.detect(el)).toBe(true);
    });
  });

  describe('extract()', () => {
    it('returns null for non-ECharts element', () => {
      const el = document.createElement('div');
      expect(echartsAdapter.extract(el)).toBeNull();
    });

    it('extracts a basic line chart with category data', () => {
      const el = document.createElement('div');
      const chart = {
        getOption: () => ({
          title: [{ text: 'Temperature Trend' }],
          xAxis: [{ name: 'Month', type: 'category', data: ['Jan', 'Feb', 'Mar', 'Apr'] }],
          yAxis: [{ name: 'Temperature (°C)' }],
          series: [{
            name: 'Temperature',
            type: 'line',
            data: [22.5, 24.1, null, 28.3],
          }],
        }),
      };
      mockWindow['echarts'] = { getInstanceByDom: () => chart };

      const result = echartsAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.title).toBe('Temperature Trend');
      expect(result!.type).toBe('line');
      expect(result!.xAxis.label).toBe('Month');
      expect(result!.series).toHaveLength(1);
      expect(result!.series[0].points).toHaveLength(4);
      expect(result!.series[0].points[0].x).toBe('Jan');
      expect(result!.series[0].points[0].y).toBe(22.5);
      expect(result!.series[0].points[2].y).toBeNull(); // null preserved
    });

    it('extracts tuple [x, y] data format', () => {
      const el = document.createElement('div');
      const chart = {
        getOption: () => ({
          xAxis: [{ type: 'value' }],
          yAxis: [{}],
          series: [{
            type: 'scatter',
            data: [[10, 20], [30, 40], [50, null]],
          }],
        }),
      };
      mockWindow['echarts'] = { getInstanceByDom: () => chart };

      const result = echartsAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series[0].points).toHaveLength(3);
      expect(result!.series[0].points[0]).toEqual({ x: 10, y: 20 });
      expect(result!.series[0].points[2].y).toBeNull();
    });

    it('extracts object { name, value } data format', () => {
      const el = document.createElement('div');
      const chart = {
        getOption: () => ({
          xAxis: [{ type: 'category', data: ['A', 'B', 'C'] }],
          yAxis: [{}],
          series: [{
            type: 'bar',
            data: [
              { name: 'A', value: 100 },
              { name: 'B', value: 200 },
              { name: 'C', value: 300 },
            ],
          }],
        }),
      };
      mockWindow['echarts'] = { getInstanceByDom: () => chart };

      const result = echartsAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series[0].points[0].x).toBe('A');
      expect(result!.series[0].points[0].y).toBe(100);
    });

    it('handles multi-series', () => {
      const el = document.createElement('div');
      const chart = {
        getOption: () => ({
          xAxis: [{ data: ['Q1', 'Q2'] }],
          yAxis: [{}],
          series: [
            { name: 'Revenue', type: 'line', data: [10, 20] },
            { name: 'Costs', type: 'line', data: [5, 15] },
          ],
        }),
      };
      mockWindow['echarts'] = { getInstanceByDom: () => chart };

      const result = echartsAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series).toHaveLength(2);
    });
  });

  describe('metadata', () => {
    it('has tier B and confidence 0.90', () => {
      expect(echartsAdapter.tier).toBe('B');
      expect(echartsAdapter.confidence).toBe(0.90);
      expect(echartsAdapter.name).toBe('echarts');
    });
  });
});
