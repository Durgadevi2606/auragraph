/**
 * @module shell/a11y/dom
 * Assembles and mounts the accessible DOM tree (AG-15, AG-16, AG-17, AG-18).
 *
 * ARIA Tree Structure (AG-REV-001 §C-2, §C-3, ADR-003, ADR-004):
 * - Application container: role="application", aria-roledescription="interactive sonified chart"
 * - Instructions: spoken upon entry into forms mode
 * - Summary: structural chart overview with axis boundaries
 * - Light DOM data point elements: roving tabindex driving native screen reader speech
 * - Live regions: polite (tiers/digests) + assertive (stop/error/boundary strictly)
 * - Accessible data table: hidden by default, toggled via 'T'
 */

import type { ChartModel, Analysis, Verbosity } from '../../domain/model/types.js';
import { formatPointAnnouncement, formatPreamble } from '../../domain/formatter/announce.js';
import { RovingTabindexManager } from './roving.js';
import { LiveRegionController } from './regions.js';
import { buildAccessibleTable } from './table.js';

export interface A11yTreeOptions {
  id?: string | undefined;
  verbosity?: Verbosity | undefined;
  locale?: string | undefined;
}

export interface A11yTreeHandle {
  rootElement: HTMLElement;
  chartElement: HTMLElement;
  tableElement: HTMLTableElement;
  roving: RovingTabindexManager;
  regions: LiveRegionController;
  pointElements: HTMLElement[][];
  unmount: () => void;
}

const SR_ONLY_STYLE_ID = 'ag-sr-only-styles';
const SR_ONLY_CSS = `
.ag-sr-only {
  position: absolute !important;
  width: 1px !important;
  height: 1px !important;
  padding: 0 !important;
  margin: -1px !important;
  overflow: hidden !important;
  clip: rect(0, 0, 0, 0) !important;
  white-space: nowrap !important;
  border: 0 !important;
}
.ag-table {
  width: 100%;
  border-collapse: collapse;
  margin-top: 1rem;
}
.ag-table th, .ag-table td {
  border: 1px solid #ccc;
  padding: 0.5rem;
  text-align: left;
}
`;

function ensureSrOnlyStyles(): void {
  if (typeof document === 'undefined') return;
  if (!document.getElementById(SR_ONLY_STYLE_ID)) {
    const style = document.createElement('style');
    style.id = SR_ONLY_STYLE_ID;
    style.textContent = SR_ONLY_CSS;
    document.head?.appendChild(style);
  }
}

let nextTreeId = 1;

export function mountA11yTree(
  hostContainer: HTMLElement,
  model: ChartModel,
  analysis: Analysis,
  options?: A11yTreeOptions,
): A11yTreeHandle {
  ensureSrOnlyStyles();

  const id = options?.id ?? `ag-${nextTreeId++}`;
  const verbosity = options?.verbosity ?? 'normal';
  const locale = options?.locale ?? 'en';

  // 1. Root container
  const root = document.createElement('div');
  root.className = 'ag-root';
  root.id = `ag-root-${id}`;

  // 2. Application container
  const chartEl = document.createElement('div');
  chartEl.id = `ag-chart-${id}`;
  chartEl.setAttribute('role', 'application');
  chartEl.setAttribute('aria-roledescription', 'interactive sonified chart');
  chartEl.setAttribute('aria-label', `${model.title}, sonified chart`);
  chartEl.setAttribute('aria-describedby', `ag-${id}-instructions ag-${id}-summary`);
  chartEl.tabIndex = 0;

  // 3. Instructions paragraph
  const instructionsP = document.createElement('p');
  instructionsP.id = `ag-${id}-instructions`;
  instructionsP.className = 'ag-sr-only';
  const totalPoints = model.series.reduce((sum, s) => sum + s.points.length, 0);
  const seriesCount = model.series.length;
  instructionsP.textContent =
    `Sonified chart, ${seriesCount} series, ${totalPoints} points. ` +
    `Space for overview, arrow keys to explore, L for landmarks, T for data table, question mark for help, Escape to exit.`;
  chartEl.appendChild(instructionsP);

  // 4. Summary paragraph
  const summaryP = document.createElement('p');
  summaryP.id = `ag-${id}-summary`;
  summaryP.className = 'ag-sr-only';
  summaryP.textContent = formatPreamble(model, {
    provenance: {
      tier: 'A',
      adapter: 'direct-input',
      confidence: 1.0,
      isEstimated: false,
      extractedAt: Date.now(),
      warnings: [],
    },
    verbosity,
  });
  chartEl.appendChild(summaryP);

  // Index landmarks for point announcements
  const landmarkMap = new Map<string, (typeof analysis.landmarks)[0]>();
  for (const lm of analysis.landmarks) {
    landmarkMap.set(`${lm.seriesId}:${lm.pointIndex}`, lm);
  }

  // 5. Data points: Light DOM for roving tabindex
  const pointElements: HTMLElement[][] = [];

  for (let s = 0; s < model.series.length; s++) {
    const series = model.series[s];
    if (!series) continue;

    const seriesGroup = document.createElement('div');
    seriesGroup.setAttribute('role', 'group');
    seriesGroup.setAttribute('aria-label', `Series ${s + 1}, ${series.name}`);

    const seriesPoints: HTMLElement[] = [];

    for (let p = 0; p < series.points.length; p++) {
      const point = series.points[p];
      if (!point) continue;

      const span = document.createElement('span');
      span.setAttribute('role', 'img');
      span.tabIndex = -1;
      span.dataset['series'] = String(s);
      span.dataset['point'] = String(p);

      const landmark = landmarkMap.get(`${series.id}:${p}`);
      const label = formatPointAnnouncement(point, {
        seriesName: series.name,
        unit: series.unit,
        landmark,
        verbosity,
        locale,
      });
      span.setAttribute('aria-label', label);

      seriesGroup.appendChild(span);
      seriesPoints.push(span);
    }

    chartEl.appendChild(seriesGroup);
    pointElements.push(seriesPoints);
  }

  root.appendChild(chartEl);

  // 6. Polite live region
  const livePolite = document.createElement('div');
  livePolite.id = `ag-${id}-live-polite`;
  livePolite.className = 'ag-sr-only';
  livePolite.setAttribute('aria-live', 'polite');
  livePolite.setAttribute('aria-atomic', 'true');
  root.appendChild(livePolite);

  // 7. Assertive live region
  const liveAssertive = document.createElement('div');
  liveAssertive.id = `ag-${id}-live-assertive`;
  liveAssertive.className = 'ag-sr-only';
  liveAssertive.setAttribute('aria-live', 'assertive');
  liveAssertive.setAttribute('aria-atomic', 'true');
  root.appendChild(liveAssertive);

  // 8. Accessible data table
  const table = buildAccessibleTable(model, analysis, `ag-${id}-table`);
  root.appendChild(table);

  // Mount to host container
  hostContainer.appendChild(root);

  const roving = new RovingTabindexManager(chartEl, pointElements);
  const regions = new LiveRegionController(livePolite, liveAssertive);

  return {
    rootElement: root,
    chartElement: chartEl,
    tableElement: table,
    roving,
    regions,
    pointElements,
    unmount: () => {
      regions.destroy();
      if (root.parentNode) {
        root.parentNode.removeChild(root);
      }
    },
  };
}
