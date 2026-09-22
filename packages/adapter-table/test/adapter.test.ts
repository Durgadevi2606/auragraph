// @vitest-environment happy-dom
/**
 * Tests for @auragraph/adapter-table (AG-34)
 */
import { describe, it, expect } from 'vitest';
import { tableAdapter } from '../src/index.js';

function createTable(html: string): HTMLElement {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
}

describe('AG-34: Table/ARIA Adapter', () => {
  describe('detect()', () => {
    it('returns false for a plain div', () => {
      const el = document.createElement('div');
      expect(tableAdapter.detect(el)).toBe(false);
    });

    it('returns true for a <table> element', () => {
      const el = document.createElement('table');
      expect(tableAdapter.detect(el)).toBe(true);
    });

    it('returns true for a div containing a <table>', () => {
      const el = createTable('<table><tr><th>A</th><th>B</th></tr></table>');
      expect(tableAdapter.detect(el)).toBe(true);
    });

    it('returns true for ARIA table role', () => {
      const el = document.createElement('div');
      el.setAttribute('role', 'table');
      expect(tableAdapter.detect(el)).toBe(true);
    });
  });

  describe('extract()', () => {
    it('returns null for empty table', () => {
      const el = document.createElement('table');
      expect(tableAdapter.extract(el)).toBeNull();
    });

    it('extracts a simple data table', () => {
      const el = createTable(`
        <table>
          <caption>Monthly Sales</caption>
          <thead>
            <tr><th>Month</th><th>Sales</th></tr>
          </thead>
          <tbody>
            <tr><td>Jan</td><td>100</td></tr>
            <tr><td>Feb</td><td>200</td></tr>
            <tr><td>Mar</td><td>150</td></tr>
          </tbody>
        </table>
      `);

      const result = tableAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.title).toBe('Monthly Sales');
      expect(result!.series).toHaveLength(1);
      expect(result!.series[0].name).toBe('Sales');
      expect(result!.series[0].points).toHaveLength(3);
      expect(result!.series[0].points[0]).toEqual({ x: 'Jan', y: 100 });
      expect(result!.series[0].points[1]).toEqual({ x: 'Feb', y: 200 });
    });

    it('extracts multi-column table as multi-series', () => {
      const el = createTable(`
        <table>
          <thead>
            <tr><th>Quarter</th><th>Revenue</th><th>Costs</th></tr>
          </thead>
          <tbody>
            <tr><td>Q1</td><td>100</td><td>50</td></tr>
            <tr><td>Q2</td><td>200</td><td>80</td></tr>
          </tbody>
        </table>
      `);

      const result = tableAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series).toHaveLength(2);
      expect(result!.series[0].name).toBe('Revenue');
      expect(result!.series[1].name).toBe('Costs');
    });

    it('handles formatted numbers (commas, currency)', () => {
      const el = createTable(`
        <table>
          <thead><tr><th>Item</th><th>Amount</th></tr></thead>
          <tbody>
            <tr><td>A</td><td>$1,234</td></tr>
            <tr><td>B</td><td>₹5,678</td></tr>
            <tr><td>C</td><td>N/A</td></tr>
          </tbody>
        </table>
      `);

      const result = tableAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series[0].points[0].y).toBe(1234);
      expect(result!.series[0].points[1].y).toBe(5678);
      expect(result!.series[0].points[2].y).toBeNull(); // N/A → null
    });

    it('handles percentage values', () => {
      const el = createTable(`
        <table>
          <thead><tr><th>Year</th><th>Growth</th></tr></thead>
          <tbody>
            <tr><td>2020</td><td>15%</td></tr>
            <tr><td>2021</td><td>-3%</td></tr>
          </tbody>
        </table>
      `);

      const result = tableAdapter.extract(el);
      expect(result).not.toBeNull();
      expect(result!.series[0].points[0].y).toBe(15);
      expect(result!.series[0].points[1].y).toBe(-3);
    });

    it('uses aria-label as title when no caption', () => {
      const table = document.createElement('table');
      table.setAttribute('aria-label', 'ARIA Labeled Table');
      table.innerHTML = `
        <thead><tr><th>X</th><th>Y</th></tr></thead>
        <tbody><tr><td>A</td><td>10</td></tr></tbody>
      `;

      const result = tableAdapter.extract(table);
      expect(result).not.toBeNull();
      expect(result!.title).toBe('ARIA Labeled Table');
    });
  });

  describe('metadata', () => {
    it('has tier C and confidence 0.70', () => {
      expect(tableAdapter.tier).toBe('C');
      expect(tableAdapter.confidence).toBe(0.70);
      expect(tableAdapter.name).toBe('table');
    });
  });
});
