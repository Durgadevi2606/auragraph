/**
 * @module @auragraph/adapter-echarts
 * ECharts data extraction adapter for AuraGraph (AG-32, AG-API-009 §4.1).
 *
 * ADAPTER CONTRACT:
 * 1. detect() is synchronous, cheap, and never throws.
 * 2. extract() returns null rather than throwing when it cannot read the chart.
 * 3. An adapter must never invent or interpolate values. Unknown is null (IR-1).
 * 4. Declared confidence must be honest; it drives what the user is told.
 * 5. All strings must come from textContent, never innerHTML.
 */

import type { DataSourceAdapter } from '@auragraph/core';
import type { ChartModelInput, ChartType, DataPointInput, SeriesInput } from '@auragraph/core';

/** Minimal shape of an ECharts option */
interface EChartsOption {
  title?: Array<{ text?: string }> | { text?: string };
  xAxis?: Array<{
    name?: string;
    type?: string;
    data?: unknown[];
  }> | {
    name?: string;
    type?: string;
    data?: unknown[];
  };
  yAxis?: Array<{
    name?: string;
    type?: string;
  }> | {
    name?: string;
    type?: string;
  };
  series?: Array<{
    name?: string;
    type?: string;
    data?: unknown[];
  }>;
}

interface EChartsLike {
  getOption?: () => EChartsOption;
  dispose?: () => void;
}

/**
 * Locate an ECharts instance from a DOM element.
 */
function getEChartsInstance(el: HTMLElement): EChartsLike | null {
  // 1. Internal ECharts property
  const anyEl = el as unknown as Record<string, unknown>;
  if (anyEl['__ec_inner__'] || anyEl['_ec_'] || anyEl['__echarts_instance__']) {
    // Element has an ECharts reference — try the global API
  }

  // 2. Use echarts.getInstanceByDom() if available
  if (typeof window !== 'undefined') {
    const echarts = (window as unknown as Record<string, unknown>)['echarts'] as
      | { getInstanceByDom?: (el: HTMLElement) => EChartsLike | null }
      | undefined;
    if (echarts && typeof echarts.getInstanceByDom === 'function') {
      try {
        const inst = echarts.getInstanceByDom(el);
        if (inst && typeof inst.getOption === 'function') {
          return inst;
        }
      } catch {
        // Suppress detection errors
      }
    }
  }

  // 3. Check for ECharts canvas child (the element itself is the container)
  const canvas = el.querySelector('canvas');
  if (canvas) {
    const canvasParent = canvas.parentElement;
    if (canvasParent && typeof window !== 'undefined') {
      const echarts = (window as unknown as Record<string, unknown>)['echarts'] as
        | { getInstanceByDom?: (el: HTMLElement) => EChartsLike | null }
        | undefined;
      if (echarts && typeof echarts.getInstanceByDom === 'function') {
        try {
          const inst = echarts.getInstanceByDom(canvasParent);
          if (inst && typeof inst.getOption === 'function') {
            return inst;
          }
        } catch {
          // Suppress
        }
      }
    }
  }

  return null;
}

function normalizeArray<T>(val: T | T[] | undefined): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function parseChartType(typeStr?: string): ChartType {
  const t = (typeStr || '').toLowerCase();
  if (t === 'bar') return 'bar';
  if (t === 'scatter') return 'scatter';
  return 'line';
}

function extractUnitFromLabel(label: string): string | undefined {
  const match = /\(([^)]+)\)|\[([^\]]+)\]/.exec(label);
  if (match) {
    return match[1] || match[2] || undefined;
  }
  return undefined;
}

export const echartsAdapter: DataSourceAdapter = {
  name: 'echarts',
  tier: 'B',
  confidence: 0.90,

  detect(el: HTMLElement): boolean {
    try {
      return getEChartsInstance(el) !== null;
    } catch {
      return false;
    }
  },

  extract(el: HTMLElement): ChartModelInput | null {
    try {
      const chart = getEChartsInstance(el);
      if (!chart || typeof chart.getOption !== 'function') {
        return null;
      }

      const option = chart.getOption();
      if (!option || !Array.isArray(option.series) || option.series.length === 0) {
        return null;
      }

      // Title extraction
      let title = 'Chart';
      const titleArr = normalizeArray(option.title);
      if (titleArr[0]?.text && typeof titleArr[0].text === 'string') {
        title = titleArr[0].text.trim();
      }

      // X Axis
      const xAxisArr = normalizeArray(option.xAxis);
      const xAxisDef = xAxisArr[0];
      const rawXLabel = xAxisDef?.name || 'X';
      const xAxisType = xAxisDef?.type;
      const xType = xAxisType === 'value' ? 'linear' : xAxisType === 'time' ? 'time' : 'category';
      const categoryData = Array.isArray(xAxisDef?.data) ? xAxisDef.data : [];

      // Y Axis
      const yAxisArr = normalizeArray(option.yAxis);
      const yAxisDef = yAxisArr[0];
      const rawYLabel = yAxisDef?.name || 'Value';
      const yUnit = extractUnitFromLabel(rawYLabel);

      // Chart type from first series
      const chartType = parseChartType(option.series[0]?.type);

      // Series extraction
      const seriesList: SeriesInput[] = [];

      for (let s = 0; s < option.series.length; s++) {
        const ecSeries = option.series[s];
        if (!ecSeries || !Array.isArray(ecSeries.data)) continue;

        const seriesName = ecSeries.name || `Series ${s + 1}`;
        const points: DataPointInput[] = [];

        for (let p = 0; p < ecSeries.data.length; p++) {
          const val = ecSeries.data[p];

          if (val === null || val === undefined) {
            // Authentic gap (IR-1)
            const xVal = categoryData[p] != null ? String(categoryData[p]) : p;
            points.push({ x: xVal, y: null });
          } else if (typeof val === 'number') {
            // Simple number — x from category data
            const xVal = categoryData[p] != null ? String(categoryData[p]) : p;
            const yVal = Number.isFinite(val) ? val : null;
            points.push({ x: xVal, y: yVal });
          } else if (Array.isArray(val)) {
            // Tuple [x, y] or [x, y, ...extra]
            const xVal = val[0] != null ? val[0] as string | number : categoryData[p] ?? p;
            const rawY = val[1];
            const yVal = typeof rawY === 'number' && Number.isFinite(rawY) ? rawY : null;
            points.push({ x: xVal, y: yVal });
          } else if (typeof val === 'object') {
            // Object { name?, value? } or { name, value: [x, y] }
            const obj = val as Record<string, unknown>;
            let xVal: string | number;
            let yVal: number | null;

            if (Array.isArray(obj['value'])) {
              xVal = (obj['value'] as unknown[])[0] as string | number ?? categoryData[p] ?? p;
              const rawY = (obj['value'] as unknown[])[1];
              yVal = typeof rawY === 'number' && Number.isFinite(rawY) ? rawY : null;
            } else if (typeof obj['value'] === 'number') {
              xVal = (obj['name'] as string) ?? categoryData[p] ?? p;
              yVal = Number.isFinite(obj['value']) ? obj['value'] : null;
            } else {
              xVal = categoryData[p] != null ? String(categoryData[p]) : p;
              yVal = null;
            }

            points.push({ x: xVal, y: yVal });
          }
        }

        if (points.length > 0) {
          seriesList.push({ name: seriesName, points });
        }
      }

      if (seriesList.length === 0) return null;

      return {
        title,
        type: chartType,
        xAxis: {
          label: rawXLabel,
          type: xType,
        },
        yAxis: {
          label: rawYLabel,
          ...(yUnit ? { unit: yUnit } : {}),
        },
        series: seriesList,
      };
    } catch {
      return null;
    }
  },
};

export const echarts = echartsAdapter;
export default echartsAdapter;
