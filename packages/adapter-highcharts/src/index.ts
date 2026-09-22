/**
 * @module @auragraph/adapter-highcharts
 * Highcharts data extraction adapter for AuraGraph (AG-31, AG-API-009 §4.1).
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

/** Minimal shape of a Highcharts chart instance */
interface HighchartsLike {
  series?: Array<{
    name?: string;
    type?: string;
    data?: Array<{
      x?: number | string;
      y?: number | null;
      name?: string;
      category?: string;
    }>;
    xData?: (number | string)[];
    yData?: (number | null)[];
    options?: {
      name?: string;
      type?: string;
    };
  }>;
  options?: {
    title?: { text?: string };
    chart?: { type?: string };
  };
  xAxis?: Array<{
    categories?: string[];
    options?: {
      title?: { text?: string };
      type?: string;
    };
  }>;
  yAxis?: Array<{
    options?: {
      title?: { text?: string };
    };
  }>;
  title?: { textStr?: string };
  update?: (...args: unknown[]) => void;
}

/**
 * Locate a Highcharts chart instance from a DOM element.
 */
function getHighchartsInstance(el: HTMLElement): HighchartsLike | null {
  // 1. Look for the chart reference on the element directly
  const anyEl = el as unknown as Record<string, unknown>;
  if (anyEl['highcharts'] && typeof anyEl['highcharts'] === 'object') {
    return anyEl['highcharts'] as HighchartsLike;
  }

  // 3. Walk up to find a parent with the chart reference
  let parent: HTMLElement | null = el;
  while (parent) {
    const parentAny = parent as unknown as Record<string, unknown>;
    if (parentAny['highcharts'] && typeof parentAny['highcharts'] === 'object') {
      return parentAny['highcharts'] as HighchartsLike;
    }
    parent = parent.parentElement;
  }

  // 4. Use global Highcharts.charts array
  if (typeof window !== 'undefined') {
    const HC = (window as unknown as Record<string, unknown>)['Highcharts'] as
      | { charts?: HighchartsLike[] }
      | undefined;
    if (HC && Array.isArray(HC.charts)) {
      for (const chart of HC.charts) {
        if (!chart) continue;
        // Match by container element
        const chartContainer = (chart as unknown as Record<string, unknown>)[
          'container'
        ] as HTMLElement | undefined;
        if (chartContainer && (chartContainer === el || el.contains(chartContainer) || chartContainer.contains(el))) {
          return chart;
        }
        // Match by renderTo
        const renderTo = (chart as unknown as Record<string, unknown>)[
          'renderTo'
        ] as HTMLElement | undefined;
        if (renderTo && (renderTo === el || el.contains(renderTo) || renderTo.contains(el))) {
          return chart;
        }
      }
    }
  }

  return null;
}

function parseChartType(typeStr?: string): ChartType {
  const t = (typeStr || '').toLowerCase();
  if (t === 'bar' || t === 'column') return 'bar';
  if (t === 'scatter') return 'scatter';
  if (t === 'area' || t === 'areaspline') return 'area';
  return 'line';
}

function extractUnitFromLabel(label: string): string | undefined {
  const match = /\(([^)]+)\)|\[([^\]]+)\]/.exec(label);
  if (match) {
    return match[1] || match[2] || undefined;
  }
  return undefined;
}

export const highchartsAdapter: DataSourceAdapter = {
  name: 'highcharts',
  tier: 'B',
  confidence: 0.90,

  detect(el: HTMLElement): boolean {
    try {
      return getHighchartsInstance(el) !== null;
    } catch {
      return false;
    }
  },

  extract(el: HTMLElement): ChartModelInput | null {
    try {
      const chart = getHighchartsInstance(el);
      if (!chart || !Array.isArray(chart.series) || chart.series.length === 0) {
        return null;
      }

      // Title extraction — textContent only, never innerHTML
      let title = 'Chart';
      if (chart.title?.textStr && typeof chart.title.textStr === 'string') {
        title = chart.title.textStr.trim();
      } else if (chart.options?.title?.text && typeof chart.options.title.text === 'string') {
        title = chart.options.title.text.trim();
      }

      // Chart type
      const globalType = chart.options?.chart?.type;
      const chartType = parseChartType(globalType || chart.series[0]?.type || chart.series[0]?.options?.type);

      // X Axis
      const xAxis = chart.xAxis?.[0];
      const rawXLabel = xAxis?.options?.title?.text || 'X';
      const categories = xAxis?.categories;
      const rawXType = xAxis?.options?.type;
      const xType = rawXType === 'linear' || rawXType === 'datetime' ? (rawXType === 'datetime' ? 'time' : 'linear') : 'category';

      // Y Axis
      const yAxis = chart.yAxis?.[0];
      const rawYLabel = yAxis?.options?.title?.text || 'Value';
      const yUnit = extractUnitFromLabel(rawYLabel);

      // Series extraction
      const seriesList: SeriesInput[] = [];

      for (let s = 0; s < chart.series.length; s++) {
        const hcSeries = chart.series[s];
        if (!hcSeries) continue;

        const seriesName = hcSeries.name || hcSeries.options?.name || `Series ${s + 1}`;
        const points: DataPointInput[] = [];

        if (Array.isArray(hcSeries.data)) {
          for (let p = 0; p < hcSeries.data.length; p++) {
            const pt = hcSeries.data[p];
            if (!pt) {
              points.push({ x: categories?.[p] ?? p, y: null });
              continue;
            }

            // X value: point.name > point.category > categories[p] > p
            const xVal = pt.name ?? pt.category ?? categories?.[p] ?? pt.x ?? p;
            // Y value: must be a finite number or null (IR-1)
            const yVal = typeof pt.y === 'number' && Number.isFinite(pt.y) ? pt.y : null;

            points.push({ x: xVal, y: yVal });
          }
        } else if (Array.isArray(hcSeries.xData) && Array.isArray(hcSeries.yData)) {
          // Fallback: raw xData/yData arrays
          for (let p = 0; p < hcSeries.yData.length; p++) {
            const xVal = hcSeries.xData[p] ?? categories?.[p] ?? p;
            const rawY = hcSeries.yData[p];
            const yVal = typeof rawY === 'number' && Number.isFinite(rawY) ? rawY : null;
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

export const highcharts = highchartsAdapter;
export default highchartsAdapter;
