/**
 * @module @auragraph/adapter-chartjs
 * Chart.js data extraction adapter for AuraGraph (AG-22, AG-API-009 §4.1).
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

interface ChartJsLike {
  type?: string;
  config?: {
    type?: string;
  };
  data?: {
    labels?: unknown[];
    datasets?: Array<{
      label?: string;
      data?: unknown[];
    }>;
  };
  options?: {
    plugins?: {
      title?: {
        text?: string | string[];
        display?: boolean;
      };
    };
    scales?: {
      x?: {
        title?: { text?: string };
        type?: string;
      };
      y?: {
        title?: { text?: string };
      };
    };
  };
  update?: () => void;
}

/**
 * Retrieve Chart.js instance associated with a canvas element.
 */
function getChartInstance(el: HTMLElement): ChartJsLike | null {
  if (!(el instanceof HTMLCanvasElement) && el.tagName?.toUpperCase() !== 'CANVAS') {
    return null;
  }

  // 1. Direct reference on canvas element (Chart.js v3/v4 / common convention)
  const anyEl = el as unknown as Record<string, unknown>;
  if (anyEl['$chartjs'] && typeof anyEl['$chartjs'] === 'object') {
    return anyEl['$chartjs'] as ChartJsLike;
  }
  if (anyEl['_chart'] && typeof anyEl['_chart'] === 'object') {
    return anyEl['_chart'] as ChartJsLike;
  }

  // 2. Global Chart.getChart(el) in Chart.js v3/v4
  if (typeof window !== 'undefined') {
    const globalChart = (window as unknown as Record<string, unknown>)['Chart'] as
      { getChart?: (target: HTMLElement) => ChartJsLike } | undefined;
    if (globalChart && typeof globalChart.getChart === 'function') {
      try {
        const inst = globalChart.getChart(el);
        if (inst) return inst;
      } catch {
        // Suppress any detection errors
      }
    }

    // 3. Chart.instances map in Chart.js v2
    const instances = (globalChart as unknown as Record<string, unknown> | undefined)?.[
      'instances'
    ] as Record<string, ChartJsLike & { canvas?: HTMLElement }> | undefined;
    if (instances && typeof instances === 'object') {
      for (const key of Object.keys(instances)) {
        const inst = instances[key];
        if (inst && inst.canvas === el) {
          return inst;
        }
      }
    }
  }

  return null;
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

export const chartjsAdapter: DataSourceAdapter = {
  name: 'chartjs',
  tier: 'A',
  confidence: 0.95,

  detect(el: HTMLElement): boolean {
    try {
      return getChartInstance(el) !== null;
    } catch {
      return false;
    }
  },

  extract(el: HTMLElement): ChartModelInput | null {
    try {
      const chart = getChartInstance(el);
      if (!chart || !chart.data || !Array.isArray(chart.data.datasets)) {
        return null;
      }

      // Title extraction
      let title = 'Chart';
      const titleOpt = chart.options?.plugins?.title?.text;
      if (Array.isArray(titleOpt)) {
        title = titleOpt.join(' ').trim();
      } else if (typeof titleOpt === 'string' && titleOpt.trim().length > 0) {
        title = titleOpt.trim();
      }

      // Chart type
      const rawType = chart.config?.type || chart.type;
      const chartType = parseChartType(rawType);

      // X Axis
      const rawXLabel = chart.options?.scales?.x?.title?.text || 'X';
      const rawXType = chart.options?.scales?.x?.type;
      const xType = rawXType === 'linear' || rawXType === 'time' ? rawXType : 'category';

      // Y Axis
      const rawYLabel = chart.options?.scales?.y?.title?.text || 'Value';
      const yUnit = extractUnitFromLabel(rawYLabel);

      // Global labels array
      const globalLabels = Array.isArray(chart.data.labels) ? chart.data.labels : [];

      // Series extraction
      const seriesList: SeriesInput[] = [];

      for (let s = 0; s < chart.data.datasets.length; s++) {
        const ds = chart.data.datasets[s];
        if (!ds) continue;

        const seriesName = ds.label || (chart.data.datasets.length > 1 ? `Series ${s + 1}` : title);
        const points: DataPointInput[] = [];
        const dataArr = Array.isArray(ds.data) ? ds.data : [];

        for (let p = 0; p < dataArr.length; p++) {
          const val = dataArr[p];

          if (val === null || val === undefined) {
            // Authentic data gap (IR-1)
            const xVal = globalLabels[p] != null ? String(globalLabels[p]) : p;
            points.push({ x: xVal, y: null });
          } else if (typeof val === 'number') {
            const xVal = globalLabels[p] != null ? String(globalLabels[p]) : p;
            const yVal = Number.isFinite(val) ? val : null;
            points.push({ x: xVal, y: yVal });
          } else if (typeof val === 'object' && val !== null) {
            const obj = val as Record<string, unknown>;
            const xVal =
              obj['x'] != null
                ? (obj['x'] as string | number)
                : globalLabels[p] != null
                  ? String(globalLabels[p])
                  : p;
            const rawY = obj['y'];
            const yVal = typeof rawY === 'number' && Number.isFinite(rawY) ? rawY : null;
            points.push({ x: xVal, y: yVal });
          }
        }

        seriesList.push({
          name: seriesName,
          points,
        });
      }

      if (seriesList.length === 0) {
        return null;
      }

      const modelInput: ChartModelInput = {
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

      return modelInput;
    } catch {
      return null;
    }
  },

  watch(el: HTMLElement, onChange: () => void): () => void {
    // Canvas mutation observer as a lightweight change detector
    if (typeof MutationObserver === 'undefined') {
      return () => {};
    }

    const observer = new MutationObserver(() => {
      onChange();
    });

    observer.observe(el, { attributes: true, attributeFilter: ['width', 'height'] });

    return () => {
      observer.disconnect();
    };
  },
};

// Aliases for convenient importing per API spec
export const chartjs = chartjsAdapter;
export default chartjsAdapter;
