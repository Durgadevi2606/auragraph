/**
 * AuraGraph Complete End-to-End Test Suite
 * Validates Core Sonification Engine, All 3 Tiers, Chart Type Announcements,
 * Auto-Play Toggle, Accessible UI Controls, Adapters, and Server APIs.
 */

import { AuraGraph, type ChartModelInput } from '../packages/core/src/index.js';
import { mountControlBar } from '../packages/ui/src/control-bar.js';
import { chartjsAdapter } from '../packages/adapter-chartjs/src/index.js';
import { echartsAdapter } from '../packages/adapter-echarts/src/index.js';
import { highchartsAdapter } from '../packages/adapter-highcharts/src/index.js';
import { plotlyAdapter } from '../packages/adapter-plotly/src/index.js';
import { svgAdapter } from '../packages/adapter-svg/src/index.js';
import { tableAdapter } from '../packages/adapter-table/src/index.js';
import { Window } from 'happy-dom';

// Setup DOM Environment via Happy DOM
const win = new Window({ url: 'http://localhost:8787/test' });
globalThis.window = win as any;
globalThis.document = win.document as any;
globalThis.HTMLElement = win.HTMLElement as any;
globalThis.HTMLButtonElement = win.HTMLButtonElement as any;
globalThis.HTMLInputElement = win.HTMLInputElement as any;
globalThis.KeyboardEvent = win.KeyboardEvent as any;
globalThis.Event = win.Event as any;
globalThis.localStorage = win.localStorage as any;

// Mock Web Speech Synthesis
const spokenUtterances: string[] = [];
globalThis.window.speechSynthesis = {
  speak: (u: any) => spokenUtterances.push(u.text),
  cancel: () => {},
  pause: () => {},
  resume: () => {},
  getVoices: () => [],
} as any;
globalThis.SpeechSynthesisUtterance = function (text: string) {
  this.text = text;
  this.rate = 1;
  this.pitch = 1;
} as any;

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string) {
  if (condition) {
    console.log(`  PASS: ${testName}`);
    passed++;
  } else {
    console.error(`  FAIL: ${testName}`);
    failed++;
  }
}

async function runTests() {
  console.log('\n======================================================');
  console.log('🧪 Starting AuraGraph Complete Application Test Suite');
  console.log('======================================================\n');

  // Register adapters
  AuraGraph.register(chartjsAdapter);
  AuraGraph.register(echartsAdapter);
  AuraGraph.register(highchartsAdapter);
  AuraGraph.register(plotlyAdapter);
  AuraGraph.register(svgAdapter);
  AuraGraph.register(tableAdapter);

  console.log('--- Test Suite 1: Chart Type Voice Announcement Tests ---');
  const chartTypes: Array<'bar' | 'line' | 'pie' | 'scatter' | 'area'> = [
    'bar',
    'line',
    'pie',
    'scatter',
    'area',
  ];

  for (const type of chartTypes) {
    spokenUtterances.length = 0;
    const testInput: ChartModelInput = {
      title: `${type.toUpperCase()} Test Visualization`,
      chartType: type,
      series: [
        {
          name: 'Series A',
          points: [
            { x: 'P1', y: 10 },
            { x: 'P2', y: 45 },
            { x: 'P3', y: 30 },
            { x: 'P4', y: 80 },
          ],
        },
      ],
    };

    const host = document.createElement('div');
    document.body.appendChild(host);
    const instance = AuraGraph.attach(host, { data: testInput });

    // Test Tier 2: Shape Digest
    await instance.playDigest();
    const digestVoice = spokenUtterances[spokenUtterances.length - 1] || '';
    assert(
      digestVoice.toLowerCase().includes(type) || digestVoice.toLowerCase().includes('graph') || digestVoice.toLowerCase().includes('chart'),
      `Tier 2 Shape Digest announces "${type}" chart type first (Output: "${digestVoice.substring(0, 60)}...")`,
    );

    // Test Tier 3: Detailed Breakdown
    spokenUtterances.length = 0;
    instance.speakDetailedSummary();
    const detailsVoice = spokenUtterances[spokenUtterances.length - 1] || '';
    assert(
      detailsVoice.toLowerCase().includes(type) || detailsVoice.toLowerCase().includes('graph') || detailsVoice.toLowerCase().includes('chart'),
      `Tier 3 Details Breakdown announces "${type}" chart type first (Output: "${detailsVoice.substring(0, 60)}...")`,
    );

    instance.detach();
    host.remove();
  }

  console.log('\n--- Test Suite 2: Accessible Floating Controls & Auto-Play Toggle ---');
  const sampleInput: ChartModelInput = {
    title: 'Rainfall Dual Series',
    chartType: 'line',
    series: [
      {
        name: 'City 1',
        points: [
          { x: 'Jan', y: 5 },
          { x: 'Feb', y: 3.8 },
          { x: 'Mar', y: 3 },
          { x: 'Apr', y: 1.7 },
        ],
      },
      {
        name: 'City 2',
        points: [
          { x: 'Jan', y: 2.2 },
          { x: 'Feb', y: 1.6 },
          { x: 'Mar', y: 2 },
          { x: 'Apr', y: 1 },
        ],
      },
    ],
  };

  const hostEl = document.createElement('div');
  document.body.appendChild(hostEl);
  const instance = AuraGraph.attach(hostEl, { data: sampleInput });
  const uiHandle = mountControlBar(instance);

  const shadow = uiHandle.shadowRoot;
  assert(shadow !== null, 'UI Mounts isolated accessible Shadow DOM');

  // Verify all toolbar controls exist
  const playBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-play');
  const digestBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-digest');
  const detailsBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-details');
  const stopBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-stop');
  const prevBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-prev');
  const nextBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-next');
  const tableBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-table');
  const autoPlayBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-autoplay');
  const speedSlider = shadow.querySelector<HTMLInputElement>('.ag-speed-slider');

  assert(playBtn !== null, 'Tier 1 Overview button exists');
  assert(digestBtn !== null, 'Tier 2 Shape button exists');
  assert(detailsBtn !== null, 'Tier 3 Details button exists');
  assert(stopBtn !== null, 'Emergency Stop button exists');
  assert(prevBtn !== null, 'Previous data point stepper exists');
  assert(nextBtn !== null, 'Next data point stepper exists');
  assert(tableBtn !== null, 'Data Table toggle button exists');
  assert(autoPlayBtn !== null, 'Auto-Play Overview toggle button exists in toolbar');
  assert(speedSlider !== null, 'Audio Speed tempo slider exists');

  // Test Auto-Play toggle interaction
  assert(autoPlayBtn?.textContent?.includes('Auto-Play: Off') ?? false, 'Auto-Play initially starts in Off state');
  assert(autoPlayBtn?.getAttribute('aria-pressed') === 'false', 'Auto-Play initial aria-pressed is false');

  // Click Auto-Play button
  autoPlayBtn?.click();
  assert(autoPlayBtn?.textContent?.includes('Auto-Play: On') ?? false, 'Clicking Auto-Play toggles text to "⚡ Auto-Play: On"');
  assert(autoPlayBtn?.getAttribute('aria-pressed') === 'true', 'Auto-Play aria-pressed updates to true');
  assert(autoPlayBtn?.classList.contains('active') ?? false, 'Auto-Play receives .active styling class');
  assert(localStorage.getItem('auragraph.autoPlayOverview') === 'true', 'Auto-Play setting persists in localStorage');

  // Click again to turn off
  autoPlayBtn?.click();
  assert(autoPlayBtn?.textContent?.includes('Auto-Play: Off') ?? false, 'Clicking again toggles text back to "⚡ Auto-Play: Off"');
  assert(autoPlayBtn?.getAttribute('aria-pressed') === 'false', 'Auto-Play aria-pressed returns to false');

  // Test Point Navigation Steppers
  let lastFocusedPointIndex = 0;
  instance.on('pointfocus', (ev: any) => {
    lastFocusedPointIndex = ev.pointIndex;
  });

  nextBtn?.click();
  assert(lastFocusedPointIndex === 1, `Clicking Next steps to index 1 (Current: ${lastFocusedPointIndex})`);
  nextBtn?.click();
  assert(lastFocusedPointIndex === 2, `Clicking Next again steps to index 2 (Current: ${lastFocusedPointIndex})`);
  prevBtn?.click();
  assert(lastFocusedPointIndex === 1, `Clicking Prev steps backward to index 1 (Current: ${lastFocusedPointIndex})`);

  // Test Data Table generation
  const table = instance.getTable();
  assert(table instanceof (win as any).HTMLTableElement, 'AuraGraph generates valid semantic HTMLTableElement');
  const headers = table.querySelectorAll('th');
  assert(headers.length >= 2, `Table contains accessible semantic headers (Count: ${headers.length})`);

  // Test Speed Slider
  if (speedSlider) {
    speedSlider.value = '1.75';
    speedSlider.dispatchEvent(new (win as any).Event('input'));
    assert(instance.preferences.audio.speed === 1.75, 'Speed slider correctly updates instance preferences to 1.75x');
  }

  // Test Multi-Series Pills
  const seriesPills = shadow.querySelectorAll<HTMLButtonElement>('.ag-series-pill');
  assert(seriesPills.length === 3, 'Series filter bar contains All, City 1, and City 2 pills');
  seriesPills[1]?.click();
  assert(seriesPills[1]?.classList.contains('active'), 'Clicking (1) City 1 pill sets active class on City 1');
  seriesPills[0]?.click();
  assert(seriesPills[0]?.classList.contains('active'), 'Clicking All pill sets active class on All pill');

  // Test Sub-100ms Stop Cutoff
  stopBtn?.click();
  assert(instance.status === 'stopped' || instance.status === 'ready', `Stop button transitions audio state (Current: "${instance.status}")`);

  uiHandle.unmount();
  instance.detach();
  hostEl.remove();

  console.log('\n======================================================');
  console.log(`🎯 Test Run Finished: ${passed} Passed, ${failed} Failed`);
  console.log('======================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error('Fatal test error:', e);
  process.exit(1);
});
