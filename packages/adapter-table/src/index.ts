/**
 * @module @auragraph/adapter-table
 * HTML table / ARIA table data extraction adapter for AuraGraph (AG-34, AG-API-009 §4.1).
 *
 * Tier C adapter — lower confidence because table structure is ambiguous.
 * First column is treated as X axis, remaining columns as Y series.
 *
 * ADAPTER CONTRACT:
 * 1. detect() is synchronous, cheap, and never throws.
 * 2. extract() returns null rather than throwing when it cannot read the chart.
 * 3. An adapter must never invent or interpolate values. Unknown is null (IR-1).
 * 4. Declared confidence must be honest; it drives what the user is told.
 * 5. All strings must come from textContent, never innerHTML.
 */

import type { DataSourceAdapter } from '@auragraph/core';
import type { ChartModelInput, DataPointInput, SeriesInput } from '@auragraph/core';

/**
 * Find the table element from the target element.
 */
function findTable(el: HTMLElement): HTMLTableElement | null {
  // 1. The element itself is a table
  if (el.tagName === 'TABLE') return el as HTMLTableElement;

  // 2. Element contains a table
  const child = el.querySelector('table');
  if (child) return child;

  // 3. ARIA table role
  if (el.getAttribute('role') === 'table') {
    // Return null — we'll handle ARIA tables via role-based parsing
    return null;
  }

  const ariaTable = el.querySelector('[role="table"]');
  if (ariaTable) return null; // handled separately

  return null;
}

/**
 * Check if element is an ARIA table (non-native <table>).
 */
function findAriaTable(el: HTMLElement): HTMLElement | null {
  if (el.getAttribute('role') === 'table') return el;
  return el.querySelector('[role="table"]');
}

/**
 * Extract header labels from a table.
 * Uses textContent only — never innerHTML (Rule 5).
 */
function extractHeaders(table: HTMLTableElement): string[] {
  const headers: string[] = [];

  // Strategy 1: Find all <th> elements in the first row that has them
  const allRows = table.rows;
  for (let r = 0; r < allRows.length; r++) {
    const row = allRows[r];
    if (!row) continue;
    const ths = row.querySelectorAll('th');
    if (ths.length > 0) {
      for (let c = 0; c < ths.length; c++) {
        headers.push((ths[c]?.textContent || '').trim());
      }
      return headers;
    }
  }

  // Strategy 2: If no <th> elements found, use the first row as headers
  if (allRows.length > 0) {
    const firstRow = allRows[0];
    if (firstRow) {
      for (let c = 0; c < firstRow.cells.length; c++) {
        headers.push((firstRow.cells[c]?.textContent || '').trim());
      }
    }
  }

  return headers;
}

/**
 * Extract data rows from a table.
 * Skips header rows (rows with <th> cells).
 */
function extractDataRows(table: HTMLTableElement): string[][] {
  const rows: string[][] = [];
  const allRows = table.rows;

  for (let r = 0; r < allRows.length; r++) {
    const row = allRows[r];
    if (!row) continue;

    // Skip rows that consist entirely of <th> cells (header rows)
    const thCount = row.querySelectorAll('th').length;
    const tdCount = row.querySelectorAll('td').length;
    if (thCount > 0 && tdCount === 0) continue;

    const cells: string[] = [];
    for (let c = 0; c < row.cells.length; c++) {
      cells.push((row.cells[c]?.textContent || '').trim());
    }
    if (cells.length > 0) {
      rows.push(cells);
    }
  }

  return rows;
}

/**
 * Parse a cell value as a number.
 * Strips common formatting: commas, currency symbols, percent signs.
 */
function parseNumericValue(str: string): number | null {
  if (!str || str === '' || str === '-' || str === 'N/A' || str === 'n/a') {
    return null;
  }

  // Remove common formatting
  const cleaned = str
    .replace(/[,$€£¥₹%]/g, '')
    .replace(/\s/g, '')
    .trim();

  if (cleaned === '') return null;

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Extract title from <caption> element.
 */
function extractCaption(table: HTMLTableElement): string {
  const caption = table.caption;
  if (caption) {
    return (caption.textContent || '').trim();
  }
  // Also check aria-label
  const ariaLabel = table.getAttribute('aria-label');
  if (ariaLabel) return ariaLabel.trim();
  return 'Data Table';
}

/**
 * Extract data from ARIA table (role-based, non-native).
 */
function extractFromAriaTable(el: HTMLElement): ChartModelInput | null {
  const rows = el.querySelectorAll('[role="row"]');
  if (rows.length < 2) return null; // Need at least header + 1 data row

  // First row = headers
  const headerRow = rows[0];
  if (!headerRow) return null;
  const headerCells = headerRow.querySelectorAll('[role="columnheader"], [role="rowheader"], [role="cell"]');
  const headers: string[] = [];
  for (let c = 0; c < headerCells.length; c++) {
    headers.push((headerCells[c]?.textContent || '').trim());
  }

  if (headers.length < 2) return null;

  // Data rows
  const dataRows: string[][] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;
    const cells = row.querySelectorAll('[role="cell"], [role="gridcell"]');
    const rowData: string[] = [];
    for (let c = 0; c < cells.length; c++) {
      rowData.push((cells[c]?.textContent || '').trim());
    }
    dataRows.push(rowData);
  }

  return buildModelFromRows(headers, dataRows, el.getAttribute('aria-label') || 'Data Table');
}

/**
 * Build a ChartModelInput from header labels and data rows.
 */
function buildModelFromRows(
  headers: string[],
  dataRows: string[][],
  title: string,
): ChartModelInput | null {
  if (headers.length < 2 || dataRows.length === 0) return null;

  const xLabel = headers[0] || 'X';
  const seriesList: SeriesInput[] = [];

  // Each column after the first becomes a series
  for (let col = 1; col < headers.length; col++) {
    const seriesName = headers[col] || `Series ${col}`;
    const points: DataPointInput[] = [];

    for (const row of dataRows) {
      const xVal = row[0] || '';
      const yRaw = row[col];
      const yVal = yRaw != null ? parseNumericValue(yRaw) : null;
      points.push({ x: xVal, y: yVal });
    }

    if (points.length > 0) {
      seriesList.push({ name: seriesName, points });
    }
  }

  if (seriesList.length === 0) return null;

  return {
    title,
    type: 'line',
    xAxis: {
      label: xLabel,
      type: 'category',
    },
    yAxis: {
      label: headers.length === 2 ? (headers[1] || 'Value') : 'Value',
    },
    series: seriesList,
  };
}

export const tableAdapter: DataSourceAdapter = {
  name: 'table',
  tier: 'C',
  confidence: 0.70,

  detect(el: HTMLElement): boolean {
    try {
      return findTable(el) !== null || findAriaTable(el) !== null;
    } catch {
      return false;
    }
  },

  extract(el: HTMLElement): ChartModelInput | null {
    try {
      // Try native <table> first
      const table = findTable(el);
      if (table) {
        const headers = extractHeaders(table);
        if (headers.length < 2) return null;

        const dataRows = extractDataRows(table);
        if (dataRows.length === 0) return null;

        return buildModelFromRows(headers, dataRows, extractCaption(table));
      }

      // Try ARIA table
      const ariaTable = findAriaTable(el);
      if (ariaTable) {
        return extractFromAriaTable(ariaTable);
      }

      return null;
    } catch {
      return null;
    }
  },
};

export const table = tableAdapter;
export default tableAdapter;
