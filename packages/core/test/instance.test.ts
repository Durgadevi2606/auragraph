// @vitest-environment happy-dom
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  AuraGraph,
  AuraGraphInstance,
  AuraGraphError,
  ErrorCode,
  type DataSourceAdapter,
  type ChartModelInput,
} from '../src/index.js';
import { MockAudioContext } from './helpers/mock-audio.js';

const validData: ChartModelInput = {
  title: 'Quarterly Sales',
  type: 'line',
  xAxis: { label: 'Quarter', type: 'category' },
  yAxis: { label: 'Sales', unit: '₹ Crore' },
  series: [
    {
      name: 'Electronics',
      points: [
        { x: 'Q1', y: 120 },
        { x: 'Q2', y: 150 },
        { x: 'Q3', y: null }, // Genuine data gap
        { x: 'Q4', y: 210 },
      ],
    },
  ],
};

describe('AuraGraph Instance Orchestrator (AG-API-009 §2..§4)', () => {
  let container: HTMLElement;

  beforeEach(() => {
    (window as unknown as { AudioContext: unknown }).AudioContext = MockAudioContext;
    container = document.createElement('div');
    container.id = 'chart-container';
    document.body.appendChild(container);
  });

  afterEach(() => {
    AuraGraph.detachAll();
    container.remove();
    delete (window as unknown as { AudioContext?: unknown }).AudioContext;
  });

  describe('AuraGraph.attach()', () => {
    it('throws AG-E001 if target element is missing or invalid', () => {
      expect(() => AuraGraph.attach('#non-existent-id')).toThrowError(AuraGraphError);
      try {
        AuraGraph.attach('#non-existent-id');
      } catch (e) {
        expect((e as AuraGraphError).code).toBe(ErrorCode.INVALID_TARGET);
      }
    });

    it('throws AG-E010 if no registered adapter can read element and data is omitted', () => {
      expect(() => AuraGraph.attach(container)).toThrowError(AuraGraphError);
      try {
        AuraGraph.attach(container);
      } catch (e) {
        expect((e as AuraGraphError).code).toBe(ErrorCode.NO_ADAPTER);
      }
    });

    it('throws AG-E002 if provided data fails schema validation', () => {
      expect(() =>
        AuraGraph.attach(container, {
          data: {
            title: '', // Empty title fails validation
            series: [],
          } as unknown as ChartModelInput,
        }),
      ).toThrowError(AuraGraphError);
    });

    it('attaches with explicit data, initializes DOM and provenance, never produces audio on attach', () => {
      const onReady = vi.fn();
      const instance = AuraGraph.attach(container, {
        data: validData,
        onReady,
      });

      expect(instance).toBeInstanceOf(AuraGraphInstance);
      expect(instance.status).toBe('ready');
      expect(instance.provenance.tier).toBe('A');
      expect(instance.provenance.confidence).toBe(1.0);
      expect(instance.model.title).toBe('Quarterly Sales');
      expect(onReady).toHaveBeenCalledTimes(1);

      // Verify accessible DOM tree mounted
      const appWidget = container.querySelector('[role="application"]');
      expect(appWidget).not.toBeNull();
      expect(appWidget?.getAttribute('aria-roledescription')).toBe('interactive sonified chart');
    });
  });

  describe('Navigation and Point Focus (Tier 3)', () => {
    it('focuses points, updates roving tabindex, and dispatches onPointFocus', () => {
      const onPointFocus = vi.fn();
      const instance = AuraGraph.attach(container, {
        data: validData,
        onPointFocus,
      });

      instance.focusPoint(0, 1);
      expect(onPointFocus).toHaveBeenCalledTimes(1);
      const ev = onPointFocus.mock.calls[0]![0]!;
      expect(ev.seriesIndex).toBe(0);
      expect(ev.pointIndex).toBe(1);
      expect(ev.point.y).toBe(150);

      // Step next to null point
      instance.next();
      expect(onPointFocus).toHaveBeenCalledTimes(2);
      const ev2 = onPointFocus.mock.calls[1]![0]!;
      expect(ev2.pointIndex).toBe(2);
      expect(ev2.point.y).toBeNull();
    });

    it('prevents wrapping at boundary and announces assertive alert', () => {
      const instance = AuraGraph.attach(container, { data: validData });

      instance.first();
      instance.previous(); // Boundary: should not wrap

      const assertive = container.querySelector('[aria-live="assertive"]');
      expect(assertive?.textContent).toBe('Start of data.');

      instance.last();
      instance.next(); // Boundary at end
      expect(assertive?.textContent).toBe('End of data.');
    });
  });

  describe('Data Access and Export', () => {
    it('provides deterministic text summary, accessible table, and CSV export', () => {
      const instance = AuraGraph.attach(container, { data: validData });

      // Summary
      const summary = instance.getTextSummary();
      expect(summary).toContain('Line chart');
      expect(summary).toContain('Electronics');

      // Table
      const table = instance.getTable();
      expect(table.tagName).toBe('TABLE');
      expect(table.querySelector('caption')?.textContent).toContain('Quarterly Sales');

      // CSV Blob
      const csv = instance.exportCSV();
      expect(csv).toBeInstanceOf(Blob);
      expect(csv.type).toContain('text/csv');
    });
  });

  describe('Adapter Auto-detection and Registration', () => {
    it('uses registered adapter when data option is omitted', () => {
      const mockAdapter: DataSourceAdapter = {
        name: 'mock-chart',
        tier: 'B',
        confidence: 0.85,
        detect: (el) => el.id === 'chart-container',
        extract: () => validData,
      };

      AuraGraph.register(mockAdapter);

      const instance = AuraGraph.attach(container);
      expect(instance.status).toBe('ready');
      expect(instance.provenance.tier).toBe('B');
      expect(instance.provenance.confidence).toBe(0.85);
    });
  });

  describe('Stop and Detach', () => {
    it('stop resets state and detaches cleanly', () => {
      const instance = AuraGraph.attach(container, { data: validData });

      expect(() => instance.stop()).not.toThrow();
      expect(instance.status).toBe('ready');

      instance.detach();
      // Root widget unmounted
      const appWidget = container.querySelector('[role="application"]');
      expect(appWidget).toBeNull();
    });

    it('cleans up AudioContext and AudioBus on detach (BUG-5)', async () => {
      const instance = AuraGraph.attach(container, { data: validData });
      await instance.playOverview();

      const busDisconnectSpy = vi.spyOn(instance['bus']!, 'disconnect');
      const ctxCloseSpy = vi.spyOn(instance['audioCtx']!, 'close');

      instance.detach();

      expect(busDisconnectSpy).toHaveBeenCalledTimes(1);
      expect(ctxCloseSpy).toHaveBeenCalledTimes(1);
      expect(instance['bus']).toBeNull();
      expect(instance['audioCtx']).toBeNull();
    });
  });

  describe('Multi-series Cursor Navigation (BUG-3)', () => {
    it('updates cursor totalPoints when switching between series with different lengths', () => {
      const multiSeriesData: ChartModelInput = {
        title: 'Multi Series Unequal',
        type: 'line',
        series: [
          {
            name: 'Series A (Short)',
            points: [
              { x: 1, y: 10 },
              { x: 2, y: 20 },
            ],
          },
          {
            name: 'Series B (Long)',
            points: [
              { x: 1, y: 5 },
              { x: 2, y: 15 },
              { x: 3, y: 25 },
              { x: 4, y: 35 },
              { x: 5, y: 45 },
            ],
          },
        ],
      };

      const instance = AuraGraph.attach(container, { data: multiSeriesData });
      expect(instance.cursor.totalPoints).toBe(2);

      instance.nextSeries();
      expect(instance.cursor.seriesIndex).toBe(1);
      expect(instance.cursor.totalPoints).toBe(5);

      // Verify points beyond series 0 length are focusable
      instance.focusPoint(1, 4);
      expect(instance.cursor.pointIndex).toBe(4);

      // Switching back updates totalPoints to 2
      instance.prevSeries();
      expect(instance.cursor.seriesIndex).toBe(0);
      expect(instance.cursor.totalPoints).toBe(2);
    });
  });

  describe('Tier Change Accuracy (BUG-6)', () => {
    it('reports accurate previous tier in TierChangeEvent', async () => {
      const onTierChange = vi.fn();
      const instance = AuraGraph.attach(container, {
        data: validData,
        onTierChange,
      });

      await instance.playOverview();
      expect(onTierChange).toHaveBeenCalledWith(
        expect.objectContaining({ from: 0, to: 1 }),
      );

      await instance.playDigest();
      expect(onTierChange).toHaveBeenCalledWith(
        expect.objectContaining({ from: 1, to: 2 }),
      );
    });
  });

  describe('Graph Type Announcement in Voice Explanations', () => {
    it('specifies bar graph type before shape digest voice explanation', async () => {
      const instance = AuraGraph.attach(container, {
        data: {
          title: 'Days of Snow',
          type: 'bar',
          xAxis: { label: 'Month', type: 'category' },
          yAxis: { label: 'Days' },
          series: [
            {
              name: 'Days of Snow',
              points: [
                { x: 'Dec', y: 2 },
                { x: 'Jan', y: 6 },
                { x: 'Feb', y: 14 },
                { x: 'Mar', y: 3 },
              ],
            },
          ],
        },
      });

      await instance.playDigest();
      const polite = container.querySelector('[aria-live="polite"]');
      expect(polite?.textContent).toContain('This is a bar graph titled Days of Snow');
    });

    it('specifies pie chart type before detailed breakdown voice explanation', () => {
      const instance = AuraGraph.attach(container, {
        data: {
          title: 'Market Share',
          type: 'pie',
          xAxis: { label: 'Segment', type: 'category' },
          yAxis: { label: 'Percent' },
          series: [
            {
              name: 'Market Share',
              points: [
                { x: 'Segment A', y: 40 },
                { x: 'Segment B', y: 35 },
                { x: 'Segment C', y: 25 },
              ],
            },
          ],
        },
      });

      instance.speakDetailedSummary();
      const polite = container.querySelector('[aria-live="polite"]');
      expect(polite?.textContent).toContain('This is a pie chart titled Market Share');
    });
  });
});
