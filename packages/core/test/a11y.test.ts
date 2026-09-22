// @vitest-environment happy-dom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { ChartModel, Analysis } from '../src/domain/model/types.js';
import {
  mountA11yTree,
  RovingTabindexManager,
  LiveRegionController,
  buildAccessibleTable,
  toggleAccessibleTable,
} from '../src/shell/a11y/index.js';

const mockModel: ChartModel = {
  title: 'Revenue Trends',
  type: 'line',
  xAxis: { label: 'Month', type: 'category' },
  yAxis: { label: 'Revenue', unit: '₹ Lakh' },
  series: [
    {
      name: 'Domestic',
      points: [
        { x: 'Jan', y: 40 },
        { x: 'Feb', y: 55 },
        { x: 'Mar', y: null }, // Genuine data gap
        { x: 'Apr', y: 90 },
      ],
    },
  ],
};

const mockAnalysis: Analysis = {
  landmarks: [
    {
      type: 'global-min',
      seriesIndex: 0,
      pointIndex: 0,
      value: 40,
      earcon: 'bass-drop',
      importance: 1,
    },
    {
      type: 'gap',
      seriesIndex: 0,
      pointIndex: 2,
      value: null,
      earcon: 'noise-hiss',
      importance: 0.9,
    },
    {
      type: 'global-max',
      seriesIndex: 0,
      pointIndex: 3,
      value: 90,
      earcon: 'bell-flourish',
      importance: 1,
    },
  ],
  stats: [
    {
      seriesIndex: 0,
      min: 40,
      max: 90,
      mean: 61.67,
      median: 55,
      stdDev: 20.95,
      iqr: 32.5,
      trend: 'rising',
      volatility: 0.34,
      nullCount: 1,
      totalCount: 4,
    },
  ],
  globalMin: 40,
  globalMax: 90,
};

describe('Accessibility Shell (AG-15..AG-18)', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    return () => {
      container.remove();
    };
  });

  describe('AG-15: ARIA Tree Structure', () => {
    it('mounts composite widget with role="application" and aria-roledescription="interactive sonified chart"', () => {
      const handle = mountA11yTree(container, mockModel, mockAnalysis);

      expect(handle.chartElement.getAttribute('role')).toBe('application');
      expect(handle.chartElement.getAttribute('aria-roledescription')).toBe(
        'interactive sonified chart',
      );
      expect(handle.chartElement.getAttribute('aria-label')).toBe('Revenue Trends, sonified chart');
      expect(handle.chartElement.tabIndex).toBe(0);

      handle.unmount();
    });

    it('creates instructions and summary referenced by aria-describedby', () => {
      const handle = mountA11yTree(container, mockModel, mockAnalysis);

      const describedBy = handle.chartElement.getAttribute('aria-describedby') || '';
      expect(describedBy).toContain('instructions');
      expect(describedBy).toContain('summary');

      const [instructionsId, summaryId] = describedBy.split(' ');
      const instructionsEl = document.getElementById(instructionsId!);
      const summaryEl = document.getElementById(summaryId!);

      expect(instructionsEl).not.toBeNull();
      expect(instructionsEl?.textContent).toContain('Space for overview');
      expect(instructionsEl?.textContent).toContain('Escape to exit');

      expect(summaryEl).not.toBeNull();
      expect(summaryEl?.textContent).toContain('Line chart');
      expect(summaryEl?.textContent).toContain('Domestic');
      expect(summaryEl?.textContent).toContain('Month');
      expect(summaryEl?.textContent).toContain('Revenue');

      handle.unmount();
    });

    it('creates light-DOM data point elements with X-First accessible names', () => {
      const handle = mountA11yTree(container, mockModel, mockAnalysis);

      expect(handle.pointElements).toHaveLength(1);
      expect(handle.pointElements[0]).toHaveLength(4);

      const firstPoint = handle.pointElements[0]![0]!;
      expect(firstPoint.getAttribute('role')).toBe('img');
      expect(firstPoint.getAttribute('aria-label')).toContain('Jan');
      expect(firstPoint.getAttribute('aria-label')).toContain('40');

      const nullPoint = handle.pointElements[0]![2]!;
      expect(nullPoint.getAttribute('aria-label')).toContain('Mar');
      expect(nullPoint.getAttribute('aria-label')).toContain('no data');

      handle.unmount();
    });
  });

  describe('AG-16: Roving Tabindex Manager', () => {
    it('maintains the critical invariant: exactly one tabindex="0" per chart', () => {
      const handle = mountA11yTree(container, mockModel, mockAnalysis);
      const { roving, chartElement, pointElements } = handle;

      // Initial state: chart element has tabindex="0", points have "-1"
      expect(chartElement.tabIndex).toBe(0);
      for (const p of pointElements[0]!) {
        expect(p.tabIndex).toBe(-1);
      }

      // Move to first point (0, 0)
      roving.focusPoint(0, 0);
      expect(chartElement.tabIndex).toBe(-1);
      expect(pointElements[0]![0]!.tabIndex).toBe(0);
      expect(pointElements[0]![1]!.tabIndex).toBe(-1);
      expect(pointElements[0]![2]!.tabIndex).toBe(-1);
      expect(pointElements[0]![3]!.tabIndex).toBe(-1);

      // Move to next point (0, 1)
      roving.focusPoint(0, 1);
      expect(pointElements[0]![0]!.tabIndex).toBe(-1);
      expect(pointElements[0]![1]!.tabIndex).toBe(0);

      // Return focus to container
      roving.focusContainer();
      expect(chartElement.tabIndex).toBe(0);
      expect(pointElements[0]![1]!.tabIndex).toBe(-1);

      handle.unmount();
    });
  });

  describe('AG-17: Live Region Policy', () => {
    it('announces Tier/digest changes on polite live region', () => {
      const politeEl = document.createElement('div');
      const assertiveEl = document.createElement('div');
      const controller = new LiveRegionController(politeEl, assertiveEl, { debounceMs: 50 });

      controller.announcePolite('Entered landmark digest');
      expect(politeEl.textContent).toBe('Entered landmark digest');
      expect(assertiveEl.textContent).toBe('');
    });

    it('reserves assertive region strictly for stop, error, and boundary events', () => {
      const politeEl = document.createElement('div');
      const assertiveEl = document.createElement('div');
      const controller = new LiveRegionController(politeEl, assertiveEl);

      controller.announceAssertive('Playback stopped.');
      expect(assertiveEl.textContent).toBe('Playback stopped.');
      expect(politeEl.textContent).toBe('');
    });

    it('coalesces rapid polite announcements to prevent screen reader flooding', async () => {
      const politeEl = document.createElement('div');
      const assertiveEl = document.createElement('div');
      const controller = new LiveRegionController(politeEl, assertiveEl, { debounceMs: 40 });

      controller.announcePolite('Message 1');
      expect(politeEl.textContent).toBe('Message 1');

      // Rapidly follow with message 2 and 3
      controller.announcePolite('Message 2');
      controller.announcePolite('Message 3');

      // Immediate content should still be Message 1 until debounce timer fires
      expect(politeEl.textContent).toBe('Message 1');

      await new Promise((resolve) => setTimeout(resolve, 60));

      // Coalesced into final message
      expect(politeEl.textContent).toBe('Message 3');
      controller.destroy();
    });
  });

  describe('AG-18: Accessible Data Table', () => {
    it('builds table with caption, col headers, row headers, and landmark notes', () => {
      const table = buildAccessibleTable(mockModel, mockAnalysis);

      expect(table.tagName).toBe('TABLE');
      expect(table.hidden).toBe(true);

      const caption = table.querySelector('caption');
      expect(caption?.textContent).toBe('Revenue Trends - data table');

      const colHeaders = table.querySelectorAll('thead th[scope="col"]');
      expect(colHeaders).toHaveLength(3); // Month, Domestic, Note
      expect(colHeaders[0]?.textContent).toBe('Month');
      expect(colHeaders[1]?.textContent).toBe('Domestic');
      expect(colHeaders[2]?.textContent).toBe('Note');

      const rows = table.querySelectorAll('tbody tr');
      expect(rows).toHaveLength(4);

      // Row 0: Jan, 40, minimum (trough)
      const row0Headers = rows[0]?.querySelectorAll('th[scope="row"]');
      expect(row0Headers?.[0]?.textContent).toBe('Jan');
      const row0Cells = rows[0]?.querySelectorAll('td');
      expect(row0Cells?.[0]?.textContent).toBe('40 ₹ Lakh');
      expect(row0Cells?.[1]?.textContent).toContain('trough');

      // Row 2: Mar, Missing, data gap note (missing data)
      const row2Cells = rows[2]?.querySelectorAll('td');
      expect(row2Cells?.[0]?.textContent).toBe('Missing');
      expect(row2Cells?.[1]?.textContent).toContain('missing data');
    });

    it('toggles table visibility and manages focus', () => {
      const table = buildAccessibleTable(mockModel, mockAnalysis);
      container.appendChild(table);

      expect(table.hidden).toBe(true);

      const isVisible1 = toggleAccessibleTable(table);
      expect(isVisible1).toBe(true);
      expect(table.hidden).toBe(false);

      const isVisible2 = toggleAccessibleTable(table, container);
      expect(isVisible2).toBe(false);
      expect(table.hidden).toBe(true);
    });
  });
});
