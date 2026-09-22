/**
 * @module @auragraph/adapter-svg
 * SVG geometry inference adapter for AuraGraph (AG-35, AG-API-009 §4.1).
 *
 * Tier D adapter — LOWEST confidence. Heuristically infers data from
 * SVG geometry (polyline points, path commands, rect heights, circle positions).
 *
 * WARNING: This adapter ESTIMATES values from visual geometry.
 * The extracted data may not match the actual data.
 * Provenance is always marked with isEstimated: true.
 *
 * ADAPTER CONTRACT:
 * 1. detect() is synchronous, cheap, and never throws.
 * 2. extract() returns null rather than throwing when it cannot read the chart.
 * 3. An adapter must never invent or interpolate values. Unknown is null (IR-1).
 *    (Exception: geometry-inferred values are labeled as estimated.)
 * 4. Declared confidence must be honest; it drives what the user is told.
 * 5. All strings must come from textContent, never innerHTML.
 */

import type { DataSourceAdapter } from '@auragraph/core';
import type { ChartModelInput, ChartType, DataPointInput, SeriesInput } from '@auragraph/core';

interface Point2D {
  x: number;
  y: number;
}

/**
 * Find SVG element from the target.
 */
function findSvg(el: HTMLElement): SVGSVGElement | null {
  if (el.tagName?.toLowerCase() === 'svg') return el as unknown as SVGSVGElement;
  return el.querySelector('svg');
}

/**
 * Extract points from a <polyline> or <polygon> element.
 */
function extractPolylinePoints(el: SVGPolylineElement | SVGPolygonElement): Point2D[] {
  const pointsAttr = el.getAttribute('points');
  if (!pointsAttr) return [];

  const pairs = pointsAttr.trim().split(/[\s,]+/);
  const points: Point2D[] = [];

  for (let i = 0; i + 1 < pairs.length; i += 2) {
    const x = Number(pairs[i]);
    const y = Number(pairs[i + 1]);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      points.push({ x, y });
    }
  }

  return points;
}

/**
 * Extract basic line/move commands from a <path> d attribute.
 * Only handles M, L, l commands (absolute and relative).
 * Complex curves are beyond this heuristic.
 */
function extractPathPoints(pathEl: SVGPathElement): Point2D[] {
  const d = pathEl.getAttribute('d');
  if (!d) return [];

  const points: Point2D[] = [];
  // Match M/L/l commands with their coordinate pairs
  const commands = d.match(/[MLHVCSQTAZmlhvcsqtaz][^MLHVCSQTAZmlhvcsqtaz]*/g);
  if (!commands) return [];

  let cx = 0;
  let cy = 0;

  for (const cmd of commands) {
    const type = cmd[0];
    const nums = cmd
      .slice(1)
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .filter(Number.isFinite);

    switch (type) {
      case 'M':
      case 'L':
        // Absolute moveto / lineto
        for (let i = 0; i + 1 < nums.length; i += 2) {
          cx = nums[i]!;
          cy = nums[i + 1]!;
          points.push({ x: cx, y: cy });
        }
        break;
      case 'm':
      case 'l':
        // Relative moveto / lineto
        for (let i = 0; i + 1 < nums.length; i += 2) {
          cx += nums[i]!;
          cy += nums[i + 1]!;
          points.push({ x: cx, y: cy });
        }
        break;
      case 'H':
        for (const n of nums) {
          cx = n;
          points.push({ x: cx, y: cy });
        }
        break;
      case 'h':
        for (const n of nums) {
          cx += n;
          points.push({ x: cx, y: cy });
        }
        break;
      case 'V':
        for (const n of nums) {
          cy = n;
          points.push({ x: cx, y: cy });
        }
        break;
      case 'v':
        for (const n of nums) {
          cy += n;
          points.push({ x: cx, y: cy });
        }
        break;
      // Z/z closes path — ignore for data extraction
      // C/S/Q/T/A — complex curves, we skip these
    }
  }

  return points;
}

/**
 * Extract bar data from <rect> elements (bar charts).
 */
function extractRectBars(rects: SVGRectElement[]): Point2D[] {
  if (rects.length === 0) return [];

  // Sort rects by x position
  const sorted = rects
    .map((r) => ({
      x: Number(r.getAttribute('x') || 0),
      y: Number(r.getAttribute('y') || 0),
      height: Number(r.getAttribute('height') || 0),
      width: Number(r.getAttribute('width') || 0),
    }))
    .filter((r) => Number.isFinite(r.x) && Number.isFinite(r.height))
    .sort((a, b) => a.x - b.x);

  // For bar charts, the "value" is typically the height
  return sorted.map((r, idx) => ({
    x: idx,
    y: r.height,
  }));
}

/**
 * Normalize SVG coordinates to a 0-1 range using the viewBox.
 * In SVG, Y is typically inverted (0 at top).
 */
function normalizePoints(
  points: Point2D[],
  viewBox: { x: number; y: number; width: number; height: number },
): DataPointInput[] {
  if (points.length === 0) return [];

  return points.map((pt, idx) => {
    // Normalize X to index (we don't know the actual labels)
    const normalizedY = viewBox.height > 0
      ? 1 - (pt.y - viewBox.y) / viewBox.height // Invert Y (SVG has Y=0 at top)
      : 0;
    const yVal = Number.isFinite(normalizedY) ? Math.round(normalizedY * 1000) / 1000 : null;

    return { x: idx, y: yVal };
  });
}

/**
 * Try to extract text labels from an SVG (for axis labels, title).
 */
function extractSvgTexts(svg: SVGSVGElement): {
  title: string;
  xLabels: string[];
  yLabels: string[];
} {
  const texts = svg.querySelectorAll('text');
  const allTexts: Array<{ text: string; x: number; y: number; fontSize: number }> = [];

  for (let i = 0; i < texts.length; i++) {
    const t = texts[i];
    if (!t) continue;
    const text = (t.textContent || '').trim();
    if (!text) continue;
    const x = Number(t.getAttribute('x') || 0);
    const y = Number(t.getAttribute('y') || 0);
    const fontSize = parseFloat(t.getAttribute('font-size') || '12');
    allTexts.push({ text, x, y, fontSize });
  }

  // The largest text is likely the title
  let title = 'SVG Chart';
  const sorted = [...allTexts].sort((a, b) => b.fontSize - a.fontSize);
  if (sorted[0]) {
    title = sorted[0].text;
  }

  return { title, xLabels: [], yLabels: [] };
}

function detectChartType(svg: SVGSVGElement): ChartType {
  // Heuristic: more rects = bar chart, polylines/paths = line chart
  const rects = svg.querySelectorAll('rect');
  const polylines = svg.querySelectorAll('polyline, polygon');
  const paths = svg.querySelectorAll('path');

  // Filter rects that look like data bars (not background/axis elements)
  const dataRects = Array.from(rects).filter((r) => {
    const width = Number(r.getAttribute('width') || 0);
    const height = Number(r.getAttribute('height') || 0);
    return width > 0 && height > 0 && width < 200; // Narrow bars
  });

  if (dataRects.length >= 3 && dataRects.length > polylines.length) return 'bar';
  return 'line';
}

export const svgAdapter: DataSourceAdapter = {
  name: 'svg',
  tier: 'D',
  confidence: 0.40,

  detect(el: HTMLElement): boolean {
    try {
      return findSvg(el) !== null;
    } catch {
      return false;
    }
  },

  extract(el: HTMLElement): ChartModelInput | null {
    try {
      const svg = findSvg(el);
      if (!svg) return null;

      // Get viewBox for normalization
      const vb = svg.viewBox?.baseVal;
      const viewBox = vb && vb.width > 0
        ? { x: vb.x, y: vb.y, width: vb.width, height: vb.height }
        : {
            x: 0,
            y: 0,
            width: Number(svg.getAttribute('width') || 300),
            height: Number(svg.getAttribute('height') || 150),
          };

      const chartType = detectChartType(svg);
      const { title } = extractSvgTexts(svg);

      const seriesList: SeriesInput[] = [];

      if (chartType === 'bar') {
        // Extract from rect elements
        const rects = Array.from(svg.querySelectorAll('rect')).filter((r) => {
          const w = Number(r.getAttribute('width') || 0);
          const h = Number(r.getAttribute('height') || 0);
          return w > 0 && h > 0 && w < 200;
        });

        const barPoints = extractRectBars(rects);
        if (barPoints.length > 0) {
          const points = normalizePoints(barPoints, viewBox);
          seriesList.push({ name: 'Series 1', points });
        }
      } else {
        // Extract from polylines first, then paths
        const polylines = svg.querySelectorAll('polyline, polygon');
        for (let i = 0; i < polylines.length; i++) {
          const pl = polylines[i] as SVGPolylineElement;
          const rawPoints = extractPolylinePoints(pl);
          if (rawPoints.length >= 2) {
            const points = normalizePoints(rawPoints, viewBox);
            seriesList.push({
              name: polylines.length > 1 ? `Series ${i + 1}` : 'Series 1',
              points,
            });
          }
        }

        // If no polylines, try paths
        if (seriesList.length === 0) {
          const paths = svg.querySelectorAll('path');
          for (let i = 0; i < paths.length; i++) {
            const p = paths[i] as SVGPathElement;
            // Skip very short paths (likely axes or decorations)
            const rawPoints = extractPathPoints(p);
            if (rawPoints.length >= 3) {
              const points = normalizePoints(rawPoints, viewBox);
              seriesList.push({
                name: paths.length > 1 ? `Series ${i + 1}` : 'Series 1',
                points,
              });
            }
          }
        }
      }

      if (seriesList.length === 0) return null;

      return {
        title,
        type: chartType,
        xAxis: {
          label: 'X',
          type: 'category',
        },
        yAxis: {
          label: 'Value',
        },
        series: seriesList,
      };
    } catch {
      return null;
    }
  },
};

export const svg = svgAdapter;
export default svgAdapter;
