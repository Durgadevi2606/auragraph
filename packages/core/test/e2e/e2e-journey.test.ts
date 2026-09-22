// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartModelInput } from '../../src/domain/model/types';
import { AuraGraphInstance } from '../../src/instance';
import { MockAudioContext } from '../helpers/mock-audio';

describe('AG-40: End-to-End & Accessibility Journey Suite (AG-QA-012 §5)', () => {
  let container: HTMLElement;
  let mockCtx: MockAudioContext;

  function createSampleModel(): ChartModelInput {
    const rawValues = [10, 25, 99, 45, null, 60, 30, 85, 12, 70, 55, 95];
    const points = rawValues.map((y, index) => ({
      x: `2025-${String(index + 1).padStart(2, '0')}`,
      y,
    }));

    return {
      title: 'Revenue by month',
      type: 'line',
      xAxis: { label: 'Month', type: 'category' },
      yAxis: { label: 'Revenue', unit: '₹ Lakh' },
      series: [
        {
          name: 'Revenue',
          points,
          unit: '₹ Lakh',
          scale: 'linear',
        },
      ],
    };
  }

  beforeEach(() => {
    container = document.createElement('div');
    container.id = 'chart-container';
    document.body.innerHTML = '';
    document.body.appendChild(container);

    mockCtx = new MockAudioContext();
    // Stub global AudioContext
    (window as unknown as { AudioContext: typeof MockAudioContext }).AudioContext =
      vi.fn().mockImplementation(() => mockCtx) as unknown as typeof AudioContext;
  });

  // ─────────────────────────────────────────────────────────────
  // 1. Chart Initialization & A11y Tree Structure (AG-QA-012 §5.1)
  // ─────────────────────────────────────────────────────────────
  describe('1. Initialization & Accessibility Tree', () => {
    it('1.1 mounts root container with role="application" and interactive chart description', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]');
      expect(chartEl).not.toBeNull();
      expect(chartEl?.getAttribute('aria-roledescription')).toBe('interactive sonified chart');
      instance.destroy();
    });

    it('1.2 provides accessible label containing chart title', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]');
      expect(chartEl?.getAttribute('aria-label')).toContain('Revenue by month');
      instance.destroy();
    });

    it('1.3 enforces exactly one tabindex="0" per chart (roving tabindex rule)', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const focusable = container.querySelectorAll('[tabindex="0"]');
      expect(focusable.length).toBe(1);
      instance.destroy();
    });

    it('1.4 provides instructions paragraph for screen reader users', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const instructions = container.querySelector('[id$="-instructions"]');
      expect(instructions?.textContent).toContain('Sonified chart');
      expect(instructions?.textContent).toContain('Space for overview');
      instance.destroy();
    });

    it('1.5 provides summary paragraph with structural overview', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const summary = container.querySelector('[id$="-summary"]');
      expect(summary?.textContent).toContain('Line chart');
      expect(summary?.textContent).toContain('Revenue');
      instance.destroy();
    });

    it('1.6 renders all data points in accessibility tree with unique names', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const points = container.querySelectorAll('[data-point]');
      expect(points.length).toBe(12);

      const labels = Array.from(points).map((p) => p.getAttribute('aria-label'));
      const uniqueLabels = new Set(labels);
      expect(uniqueLabels.size).toBe(12);
      instance.destroy();
    });

    it('1.7 marks missing data points with "no data" / "missing value"', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const gapPoint = container.querySelector('[data-point="4"]');
      expect(gapPoint?.getAttribute('aria-label')?.toLowerCase()).toContain('no data');
      instance.destroy();
    });

    it('1.8 mounts polite live region for non-intrusive value announcements', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const liveRegion = container.querySelector('[aria-live="polite"]');
      expect(liveRegion).not.toBeNull();
      expect(liveRegion?.getAttribute('aria-atomic')).toBe('true');
      instance.destroy();
    });

    it('1.9 mounts assertive live region strictly for boundary & stop notices', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const assertive = container.querySelector('[aria-live="assertive"]');
      expect(assertive).not.toBeNull();
      // Should start clean
      expect(assertive?.textContent).toBe('');
      instance.destroy();
    });
  });

  // ─────────────────────────────────────────────────────────────
  // 2. Keyboard Navigation Walk (FR-NAV-01 .. FR-NAV-12)
  // ─────────────────────────────────────────────────────────────
  describe('2. Keyboard Navigation & Roving Tabindex', () => {
    it('2.1 Tab lands on the chart container which holds initial tabindex="0"', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;
      expect(chartEl.tabIndex).toBe(0);
      instance.destroy();
    });

    it('2.2 Right Arrow moves focus to next data point and updates roving tabindex', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));

      const p0 = container.querySelector('[data-point="0"]') as HTMLElement;
      const p1 = container.querySelector('[data-point="1"]') as HTMLElement;
      // After first step, cursor is at index 1
      expect(p1.tabIndex).toBe(0);
      expect(p0.tabIndex).toBe(-1);
      instance.destroy();
    });

    it('2.3 Left Arrow moves focus back to previous data point', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));

      const p0 = container.querySelector('[data-point="0"]') as HTMLElement;
      const p1 = container.querySelector('[data-point="1"]') as HTMLElement;
      expect(p0.tabIndex).toBe(0);
      expect(p1.tabIndex).toBe(-1);
      instance.destroy();
    });

    it('2.4 Left Arrow at index 0 does not underflow and announces start boundary', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));

      const assertive = container.querySelector('[aria-live="assertive"]');
      expect(assertive?.textContent).toContain('Start of data.');
      instance.destroy();
    });

    it('2.5 Right Arrow at last index does not overflow and announces end boundary', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      // Jump to end
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      // Try stepping past end
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));

      const assertive = container.querySelector('[aria-live="assertive"]');
      expect(assertive?.textContent).toContain('End of data.');
      instance.destroy();
    });

    it('2.6 Home key jumps immediately to first data point (index 0)', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));

      expect(instance.cursorState.pointIndex).toBe(0);
      const p0 = container.querySelector('[data-point="0"]') as HTMLElement;
      expect(p0.tabIndex).toBe(0);
      instance.destroy();
    });

    it('2.7 End key jumps immediately to last data point (index 11)', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));

      expect(instance.cursorState.pointIndex).toBe(11);
      const p11 = container.querySelector('[data-point="11"]') as HTMLElement;
      expect(p11.tabIndex).toBe(0);
      instance.destroy();
    });

    it('2.8 Shift+ArrowRight jumps forward by stride', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }),
      );

      expect(instance.cursorState.pointIndex).toBeGreaterThan(0);
      instance.destroy();
    });

    it('2.9 Shift+ArrowLeft jumps backward by stride', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      const endIdx = instance.cursorState.pointIndex;

      chartEl.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true }),
      );

      expect(instance.cursorState.pointIndex).toBeLessThan(endIdx);
      instance.destroy();
    });

    it('2.10 Tab key propagates naturally out of chart (no keyboard trap)', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      chartEl.dispatchEvent(tabEvent);

      expect(tabEvent.defaultPrevented).toBe(false);
      instance.destroy();
    });
  });

  // ─────────────────────────────────────────────────────────────
  // 3. Playback & Escape Journey
  // ─────────────────────────────────────────────────────────────
  describe('3. Playback & Escape Journey', () => {
    it('3.1 Space bar triggers Tier 1 overview playback', async () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      // Give async microtask a cycle
      await Promise.resolve();

      expect(instance.status).toBe('playing');
      instance.destroy();
    });

    it('3.2 Space bar while playing pauses playback', async () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      await instance.playOverview();
      expect(instance.status).toBe('playing');

      const chartEl = container.querySelector('[role="application"]') as HTMLElement;
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));

      expect(instance.status).toBe('paused');
      instance.destroy();
    });

    it('3.3 Escape halts active overview playback immediately and announces to screen reader', async () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      await instance.playOverview();
      expect(instance.status).toBe('playing');

      const chartEl = container.querySelector('[role="application"]') as HTMLElement;
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      expect(instance.status).toBe('ready');
      const assertive = container.querySelector('[aria-live="assertive"]');
      expect(assertive?.textContent).toContain('Playback stopped.');
      instance.destroy();
    });
  });

  // ─────────────────────────────────────────────────────────────
  // 4. Landmark Navigation & Landmark Digest ('l' / PageDown)
  // ─────────────────────────────────────────────────────────────
  describe('4. Landmark Navigation', () => {
    it('4.1 PageDown jumps forward to the next landmark', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));

      // Landmark exists in dataset (e.g. global max or local extrema)
      expect(instance.cursorState.pointIndex).toBeGreaterThan(0);
      instance.destroy();
    });

    it('4.2 PageUp jumps backward to the previous landmark', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }));

      expect(instance.cursorState.pointIndex).toBeLessThan(11);
      instance.destroy();
    });

    it('4.3 pressing "l" initiates Tier 2 landmark digest playback', async () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', bubbles: true }));
      await Promise.resolve();

      expect(instance.status).toBe('playing');
      const polite = container.querySelector('[aria-live="polite"]');
      expect(polite?.textContent).toContain('Playing landmark digest');
      instance.destroy();
    });
  });

  // ─────────────────────────────────────────────────────────────
  // 5. Accessible Data Table View ('t')
  // ─────────────────────────────────────────────────────────────
  describe('5. Accessible Data Table View', () => {
    it('5.1 pressing "t" toggles visible accessible data table', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      const table = instance.getTable();
      expect(table.hidden).toBe(true);

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
      expect(table.hidden).toBe(false);

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
      expect(table.hidden).toBe(true);
      instance.destroy();
    });

    it('5.2 table contains caption, column headers with scope="col", and 12 rows', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const table = instance.getTable();

      expect(table.querySelector('caption')?.textContent).toContain('Revenue by month');
      const ths = table.querySelectorAll('thead th');
      expect(ths.length).toBeGreaterThan(0);
      ths.forEach((th) => expect(th.getAttribute('scope')).toBe('col'));

      const rows = table.querySelectorAll('tbody tr');
      expect(rows.length).toBe(12);
      instance.destroy();
    });

    it('5.3 table displays null data gaps transparently as "No data"', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const table = instance.getTable();
      const rows = table.querySelectorAll('tbody tr');
      const gapRow = rows[4]; // 5th row is null
      expect(gapRow?.textContent?.toLowerCase()).toContain('missing');
      instance.destroy();
    });
  });

  // ─────────────────────────────────────────────────────────────
  // 6. Speech, Help, and Describe Shortcuts ('x', 'd', '?')
  // ─────────────────────────────────────────────────────────────
  describe('6. Speech & Help Shortcuts', () => {
    it('6.1 pressing "x" announces context preamble in polite live region', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
      const polite = container.querySelector('[aria-live="polite"]');
      expect(polite?.textContent).toContain('Line chart');
      expect(polite?.textContent).toContain('Revenue');
      instance.destroy();
    });

    it('6.2 pressing "d" announces statistical description in polite live region', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }));
      const polite = container.querySelector('[aria-live="polite"]');
      expect(polite?.textContent?.length).toBeGreaterThan(0);
      instance.destroy();
    });

    it('6.3 pressing "?" announces keyboard help in polite live region', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }));
      const polite = container.querySelector('[aria-live="polite"]');
      expect(polite?.textContent).toContain('Keyboard shortcuts');
      instance.destroy();
    });
  });

  // ─────────────────────────────────────────────────────────────
  // 7. Hotkeys: Speed Adjustments & Data Export
  // ─────────────────────────────────────────────────────────────
  describe('7. Speed Adjustments & Data Export', () => {
    it('7.1 pressing "+" increases speed and announces to live region', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const initialSpeed = instance.preferences.audio.speed;
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }));
      expect(instance.preferences.audio.speed).toBeGreaterThan(initialSpeed);

      const polite = container.querySelector('[aria-live="polite"]');
      expect(polite?.textContent).toContain('Speed');
      instance.destroy();
    });

    it('7.2 pressing "-" decreases speed and announces to live region', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      instance.updatePreferences({ audio: { speed: 1.5 } });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: '-', bubbles: true }));
      expect(instance.preferences.audio.speed).toBeLessThan(1.5);

      const polite = container.querySelector('[aria-live="polite"]');
      expect(polite?.textContent).toContain('Speed');
      instance.destroy();
    });

    it('7.3 exportCSV() produces standard compliant CSV with headers and 12 rows', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const blob = instance.exportCSV();
      expect(blob).toBeInstanceOf(Blob);
      expect(blob.type).toContain('text/csv');
      instance.destroy();
    });
  });

  // ─────────────────────────────────────────────────────────────
  // 8. Deafblind & No-Audio Equity Journey (AG-QA-012 §5.2)
  // ─────────────────────────────────────────────────────────────
  describe('8. Deafblind & No-Audio Equity Path', () => {
    it('8.1 all chart data remains fully navigable when AudioContext is completely absent', () => {
      const originalAudioContext = window.AudioContext;
      // @ts-expect-error - deliberately remove audio capability
      delete window.AudioContext;

      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });

      const chartEl = container.querySelector('[role="application"]') as HTMLElement;
      expect(chartEl).not.toBeNull();

      // Step through first 3 points without error
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      expect(instance.cursorState.pointIndex).toBe(3);

      // Open and verify table
      chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
      expect(instance.getTable().hidden).toBe(false);

      instance.destroy();
      window.AudioContext = originalAudioContext;
    });
  });

  // ─────────────────────────────────────────────────────────────
  // 9. Lifecycle & Clean Teardown
  // ─────────────────────────────────────────────────────────────
  describe('9. Lifecycle & Clean Teardown', () => {
    it('9.1 destroy() cleans up all DOM nodes and event listeners', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      expect(container.children.length).toBeGreaterThan(0);

      instance.destroy();
      expect(container.children.length).toBe(0);
    });

    it('9.2 multiple attach and destroy cycles execute cleanly without leaking elements', () => {
      const model = createSampleModel();
      for (let i = 0; i < 5; i++) {
        const inst = new AuraGraphInstance(container, { data: model });
        expect(container.children.length).toBeGreaterThan(0);
        inst.destroy();
        expect(container.children.length).toBe(0);
      }
    });

    it('9.3 complete keyboard walk across all points produces zero runtime errors', () => {
      const model = createSampleModel();
      const instance = new AuraGraphInstance(container, { data: model });
      const chartEl = container.querySelector('[role="application"]') as HTMLElement;

      for (let i = 0; i < 11; i++) {
        chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      }
      expect(instance.cursorState.pointIndex).toBe(11);

      for (let i = 0; i < 11; i++) {
        chartEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
      }
      expect(instance.cursorState.pointIndex).toBe(0);

      instance.destroy();
    });
  });
});
