/**
 * @module shell/a11y/table
 * Accessible data table implementation (AG-18, AG-REV-001 §P5).
 *
 * Equity promise: If audio fails or user is deafblind (Priya journey),
 * the entire dataset is accessible as a semantic HTML table via the 'T' key.
 * Never fabricated; authentic null data rendered as "Missing".
 */

import type { ChartModel, Analysis } from '../../domain/model/types.js';
import { LANDMARK_NAMES } from '../../domain/formatter/announce.js';

export function buildAccessibleTable(
  model: ChartModel,
  analysis: Analysis,
  tableId?: string
): HTMLTableElement {
  const table = document.createElement('table');
  table.className = 'ag-table';
  table.hidden = true;
  if (tableId) {
    table.id = tableId;
  }

  // 1. Caption
  const caption = document.createElement('caption');
  caption.textContent = `${model.title} - data table`;
  table.appendChild(caption);

  // Index landmarks by series and point index
  const landmarkMap = new Map<string, string[]>();
  for (const lm of analysis.landmarks) {
    const key = `${lm.seriesId}:${lm.pointIndex}`;
    const name = LANDMARK_NAMES[lm.type] ?? lm.type;
    const existing = landmarkMap.get(key);
    if (existing) {
      existing.push(name);
    } else {
      landmarkMap.set(key, [name]);
    }
  }

  // 2. Head
  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');

  const xTh = document.createElement('th');
  xTh.scope = 'col';
  xTh.textContent = model.xAxis.label || 'X';
  headerRow.appendChild(xTh);

  const seriesCount = model.series.length;
  for (let s = 0; s < seriesCount; s++) {
    const series = model.series[s];
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = series ? (series.name || `Series ${s + 1}`) : `Series ${s + 1}`;
    headerRow.appendChild(th);
  }

  const noteTh = document.createElement('th');
  noteTh.scope = 'col';
  noteTh.textContent = 'Note';
  headerRow.appendChild(noteTh);

  thead.appendChild(headerRow);
  table.appendChild(thead);

  // 3. Body
  const tbody = document.createElement('tbody');
  const maxPoints = Math.max(...model.series.map((s) => s.points.length), 0);

  for (let p = 0; p < maxPoints; p++) {
    const row = document.createElement('tr');

    // Row header (X value)
    const rowTh = document.createElement('th');
    rowTh.scope = 'row';
    const firstSeriesPoint = model.series[0]?.points[p];
    rowTh.textContent = firstSeriesPoint ? String(firstSeriesPoint.x) : String(p);
    row.appendChild(rowTh);

    // Value cells
    const rowNotes: string[] = [];
    for (let s = 0; s < seriesCount; s++) {
      const td = document.createElement('td');
      const point = model.series[s]?.points[p];
      if (point) {
        if (point.y === null) {
          td.textContent = 'Missing';
        } else {
          const unit = model.yAxis.unit ? ` ${model.yAxis.unit}` : '';
          td.textContent = `${point.y}${unit}`;
        }
      } else {
        td.textContent = '—';
      }
      row.appendChild(td);

      const series = model.series[s];
      const notes = series ? landmarkMap.get(`${series.id}:${p}`) : undefined;
      if (notes && notes.length > 0) {
        const prefix = seriesCount > 1 ? `Series ${s + 1}: ` : '';
        rowNotes.push(`${prefix}${notes.join(', ')}`);
      }
    }

    // Notes cell
    const noteTd = document.createElement('td');
    noteTd.textContent = rowNotes.length > 0 ? rowNotes.join('; ') : '—';
    row.appendChild(noteTd);

    tbody.appendChild(row);
  }

  table.appendChild(tbody);
  return table;
}

/**
 * Toggle the visibility of the accessible data table.
 * Returns true if the table is now visible, false if hidden.
 */
export function toggleAccessibleTable(
  table: HTMLTableElement,
  returnFocusEl?: HTMLElement | null
): boolean {
  if (table.hidden) {
    table.hidden = false;
    table.tabIndex = -1;
    table.focus();
    return true;
  } else {
    table.hidden = true;
    if (returnFocusEl) {
      returnFocusEl.focus();
    }
    return false;
  }
}
