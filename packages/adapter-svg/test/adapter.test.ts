// @vitest-environment happy-dom
/**
 * Tests for @auragraph/adapter-svg (AG-35)
 */
import { describe, it, expect } from 'vitest';
import { svgAdapter } from '../src/index.js';

function createSvgElement(svgContent: string): HTMLElement {
  const div = document.createElement('div');
  div.innerHTML = svgContent;
  return div;
}

describe('AG-35: SVG Geometry Inference Adapter', () => {
  describe('detect()', () => {
    it('returns false for a plain div', () => {
      const el = document.createElement('div');
      expect(svgAdapter.detect(el)).toBe(false);
    });

    it('returns true for an SVG element', () => {
      const el = createSvgElement('<svg width="300" height="200"></svg>');
      expect(svgAdapter.detect(el)).toBe(true);
    });

    it('returns true for a div containing SVG', () => {
      const el = createSvgElement('<div><svg width="300" height="200"><polyline points="0,100 100,50 200,75"/></svg></div>');
      expect(svgAdapter.detect(el)).toBe(true);
    });
  });

  describe('extract()', () => {
    it('returns null for element with no SVG', () => {
      const el = document.createElement('div');
      expect(svgAdapter.extract(el)).toBeNull();
    });

    it('returns null for empty SVG', () => {
      const el = createSvgElement('<svg width="300" height="200"></svg>');
      const result = svgAdapter.extract(el);
      expect(result).toBeNull();
    });

    it('extracts data from polyline', () => {
      const el = createSvgElement(`
        <svg viewBox="0 0 300 200">
          <polyline points="0,200 100,100 200,50 300,150"/>
        </svg>
      `);

      const result = svgAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.type).toBe('line');
      expect(result!.series).toHaveLength(1);
      expect(result!.series[0].points.length).toBe(4);
      // Y values should be normalized (inverted — SVG has 0 at top)
      // Point (0,200) on 200-height viewBox → normalized Y = 0
      // Point (200,50) → normalized Y = 0.75
      expect(result!.series[0].points[0].y).toBe(0);
      expect(result!.series[0].points[2].y).toBe(0.75);
    });

    it('extracts data from path with M/L commands', () => {
      const el = createSvgElement(`
        <svg viewBox="0 0 300 200">
          <path d="M 0 200 L 100 100 L 200 50 L 300 150"/>
        </svg>
      `);

      const result = svgAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series).toHaveLength(1);
      expect(result!.series[0].points.length).toBe(4);
    });

    it('detects bar chart from rect elements', () => {
      const el = createSvgElement(`
        <svg viewBox="0 0 400 200">
          <rect x="10" y="50" width="30" height="150"/>
          <rect x="50" y="100" width="30" height="100"/>
          <rect x="90" y="20" width="30" height="180"/>
          <rect x="130" y="80" width="30" height="120"/>
        </svg>
      `);

      const result = svgAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.type).toBe('bar');
      expect(result!.series[0].points.length).toBe(4);
    });

    it('extracts title from largest text element', () => {
      const el = createSvgElement(`
        <svg viewBox="0 0 300 200">
          <text x="150" y="20" font-size="16">Monthly Data</text>
          <text x="10" y="100" font-size="12">X Axis</text>
          <polyline points="0,200 100,100 200,50"/>
        </svg>
      `);

      const result = svgAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.title).toBe('Monthly Data');
    });
  });

  describe('metadata', () => {
    it('has tier D and confidence 0.40', () => {
      expect(svgAdapter.tier).toBe('D');
      expect(svgAdapter.confidence).toBe(0.40);
      expect(svgAdapter.name).toBe('svg');
    });
  });
});
