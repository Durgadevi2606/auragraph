/**
 * @module @auragraph/adapter-plotly
 * Plotly.js data extraction adapter for AuraGraph (AG-33, AG-API-009 §4.1).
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

/** Minimal shape of Plotly internal data */
interface PlotlyTrace {
  x?: unknown[];
  y?: unknown[];
  name?: string;
  type?: string;
  mode?: string;
}

interface PlotlyLayout {
  title?: { text?: string } | string;
  xaxis?: {
    title?: { text?: string } | string;
    type?: string;
  };
  yaxis?: {
    title?: { text?: string } | string;
    type?: string;
  };
}

interface PlotlyElement extends HTMLElement {
  data?: PlotlyTrace[];
  layout?: PlotlyLayout;
  _fullData?: PlotlyTrace[];
  _fullLayout?: PlotlyLayout;
}

/**
 * Detect if an element is a Plotly chart.
 */
function isPlotlyElement(el: HTMLElement): el is PlotlyElement {
  // Plotly charts have the js-plotly-plot class or internal _fullData
  if (el.classList.contains('js-plotly-plot')) return true;
  if (el.classList.contains('plotly')) return true;
  const anyEl = el as unknown as Record<string, unknown>;
  if (anyEl['_fullData'] && Array.isArray(anyEl['_fullData'])) return true;
  if (anyEl['data'] && Array.isArray(anyEl['data'])) return true;
  return false;
}

function parseChartType(typeStr?: string, modeStr?: string): ChartType {
  const t = (typeStr || '').toLowerCase();
  if (t === 'bar') return 'bar';
  if (t === 'scatter' || t === 'scattergl') {
    // Check mode for lines vs points
    const m = (modeStr || '').toLowerCase();
    if (m.includes('lines')) return 'line';
    return 'scatter';
  }
  return 'line';
}

function extractTitleText(title: { text?: string } | string | undefined): string {
  if (!title) return '';
  if (typeof title === 'string') return title.trim();
  if (typeof title.text === 'string') return title.text.trim();
  return '';
}

function extractUnitFromLabel(label: string): string | undefined {
  const match = /\(([^)]+)\)|\[([^\]]+)\]/.exec(label);
  if (match) {
    return match[1] || match[2] || undefined;
  }
  return undefined;
}

export const plotlyAdapter: DataSourceAdapter = {
  name: 'plotly',
  tier: 'B',
  confidence: 0.85,

  detect(el: HTMLElement): boolean {
    try {
      return isPlotlyElement(el);
    } catch {
      return false;
    }
  },

  extract(el: HTMLElement): ChartModelInput | null {
    try {
      if (!isPlotlyElement(el)) return null;

      // Prefer _fullData (processed) over raw data
      const traces = el._fullData || el.data;
      const layout = el._fullLayout || el.layout;

      if (!traces || !Array.isArray(traces) || traces.length === 0) {
        return null;
      }

      // Title
      const title = extractTitleText(layout?.title) || 'Chart';

      // X Axis
      const xAxisTitle = extractTitleText(layout?.xaxis?.title) || 'X';
      const rawXType = layout?.xaxis?.type;
      const xType = rawXType === 'linear' ? 'linear' : rawXType === 'date' ? 'time' : 'category';

      // Y Axis
      const yAxisTitle = extractTitleText(layout?.yaxis?.title) || 'Value';
      const yUnit = extractUnitFromLabel(yAxisTitle);

      // Chart type from first trace
      const chartType = parseChartType(traces[0]?.type, traces[0]?.mode);

      // Series extraction
      const seriesList: SeriesInput[] = [];

      for (let s = 0; s < traces.length; s++) {
        const trace = traces[s];
        if (!trace) continue;

        const seriesName = trace.name || `Series ${s + 1}`;
        const xArr = Array.isArray(trace.x) ? trace.x : [];
        const yArr = Array.isArray(trace.y) ? trace.y : [];

        // Use the longer array length
        const len = Math.max(xArr.length, yArr.length);
        if (len === 0) continue;

        const points: DataPointInput[] = [];

        for (let p = 0; p < len; p++) {
          const xVal = xArr[p] != null ? (xArr[p] as string | number) : p;
          const rawY = yArr[p];
          const yVal = typeof rawY === 'number' && Number.isFinite(rawY) ? rawY : null;

          points.push({ x: xVal, y: yVal });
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
          label: xAxisTitle,
          type: xType,
        },
        yAxis: {
          label: yAxisTitle,
          ...(yUnit ? { unit: yUnit } : {}),
        },
        series: seriesList,
      };
    } catch {
      return null;
    }
  },
};

export const plotly = plotlyAdapter;
export default plotlyAdapter;
