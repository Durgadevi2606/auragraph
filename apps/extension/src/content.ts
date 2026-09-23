/**
 * @module extension/content
 * AuraGraph Content Script for Chrome / Edge Extension.
 *
 * Runs on every visited web page, scans for charts using registered adapters,
 * injects accessible badges, and mounts AuraGraph sonification & keyboard navigation.
 */

import { AuraGraph, type AuraGraphInstance } from '@auragraph/core';
import { attachControls } from '@auragraph/ui';
import { chartjsAdapter } from '@auragraph/adapter-chartjs';
import { echartsAdapter } from '@auragraph/adapter-echarts';
import { highchartsAdapter } from '@auragraph/adapter-highcharts';
import { plotlyAdapter } from '@auragraph/adapter-plotly';
import { svgAdapter } from '@auragraph/adapter-svg';
import { tableAdapter } from '@auragraph/adapter-table';

// ── Register all universal adapters ──
AuraGraph.register(chartjsAdapter);
AuraGraph.register(echartsAdapter);
AuraGraph.register(highchartsAdapter);
AuraGraph.register(plotlyAdapter);
AuraGraph.register(svgAdapter);
AuraGraph.register(tableAdapter);

interface DetectedChart {
  id: string;
  element: HTMLElement;
  badge: HTMLElement;
  instance: AuraGraphInstance | null;
}

const detectedCharts: Map<HTMLElement, DetectedChart> = new Map();
let chartCounter = 0;

/** Inject badge styles into the page */
function injectStyles(): void {
  if (document.getElementById('auragraph-extension-styles')) return;

  const styleEl = document.createElement('style');
  styleEl.id = 'auragraph-extension-styles';
  styleEl.textContent = `
    .auragraph-badge-container {
      position: absolute !important;
      top: 8px !important;
      right: 8px !important;
      z-index: 2147483640 !important;
      display: flex !important;
      align-items: center !important;
      gap: 8px !important;
      font-family: system-ui, -apple-system, sans-serif !important;
    }
    .auragraph-sonify-badge {
      display: inline-flex !important;
      align-items: center !important;
      gap: 6px !important;
      padding: 6px 12px !important;
      background: rgba(15, 23, 42, 0.92) !important;
      color: #38bdf8 !important;
      font-size: 12px !important;
      font-weight: 600 !important;
      border-radius: 9999px !important;
      border: 1px solid rgba(56, 189, 248, 0.4) !important;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4), 0 0 8px rgba(56, 189, 248, 0.2) !important;
      cursor: pointer !important;
      transition: all 0.2s ease !important;
      user-select: none !important;
    }
    .auragraph-sonify-badge:hover,
    .auragraph-sonify-badge:focus-visible {
      background: #0f172a !important;
      border-color: #38bdf8 !important;
      color: #7dd3fc !important;
      box-shadow: 0 4px 20px rgba(56, 189, 248, 0.5) !important;
      transform: translateY(-1px) !important;
      outline: 2px solid #38bdf8 !important;
      outline-offset: 2px !important;
    }
    .auragraph-sonify-badge.active {
      background: rgba(6, 78, 59, 0.95) !important;
      border-color: #10b981 !important;
      color: #6ee7b7 !important;
      box-shadow: 0 0 12px rgba(16, 185, 129, 0.4) !important;
    }
    .auragraph-relative-parent {
      position: relative !important;
    }
  `;
  document.head.appendChild(styleEl);
}

/** Check if an element can be sonified by registered adapters */
function canSonify(el: HTMLElement): boolean {
  // Check Chart.js, Highcharts, ECharts, Plotly, SVG, Table
  if (chartjsAdapter.detect(el)) return true;
  if (echartsAdapter.detect(el)) return true;
  if (highchartsAdapter.detect(el)) return true;
  if (plotlyAdapter.detect(el)) return true;
  if (svgAdapter.detect(el)) return true;
  if (tableAdapter.detect(el)) return true;
  return false;
}

/** Attach AuraGraph to a target chart element */
function activateChart(entry: DetectedChart): void {
  if (entry.instance) {
    // Already active; focus the chart widget
    const appEl = entry.element.parentElement?.querySelector('[role="application"]') as HTMLElement;
    appEl?.focus();
    return;
  }

  try {
    const instance = AuraGraph.attach(entry.element);
    entry.instance = instance;
    attachControls(instance);

    // Update badge state
    entry.badge.classList.add('active');
    entry.badge.innerHTML = `<span aria-hidden="true">🎧</span><span>Active · Press Space</span>`;
    entry.badge.setAttribute('aria-pressed', 'true');

    // Announce to screen reader
    const srAlert = document.createElement('div');
    srAlert.setAttribute('role', 'alert');
    srAlert.setAttribute('aria-live', 'assertive');
    srAlert.style.position = 'absolute';
    srAlert.style.left = '-9999px';
    srAlert.textContent = `AuraGraph attached to chart. Press Space to play overview, L for landmarks, or arrow keys to step through data.`;
    document.body.appendChild(srAlert);
    setTimeout(() => srAlert.remove(), 4000);

    // Update extension badge count
    notifyBackground();
  } catch (err) {
    console.warn('[AuraGraph Extension] Failed to attach:', err);
    entry.badge.textContent = '⚠️ Could not sonify';
  }
}

/** Mount floating sonification badge on a detected chart */
function mountBadge(el: HTMLElement): void {
  if (detectedCharts.has(el)) return;

  const chartId = `auragraph-chart-${++chartCounter}`;
  const container = document.createElement('div');
  container.className = 'auragraph-badge-container';

  const badge = document.createElement('button');
  badge.type = 'button';
  badge.className = 'auragraph-sonify-badge';
  badge.setAttribute('aria-label', 'Sonify this chart with AuraGraph (Alt+Shift+A)');
  badge.innerHTML = `<span aria-hidden="true">🎧</span><span>Sonify Chart</span>`;

  const entry: DetectedChart = {
    id: chartId,
    element: el,
    badge,
    instance: null,
  };

  badge.addEventListener('click', (e) => {
    e.stopPropagation();
    activateChart(entry);
  });

  container.appendChild(badge);

  // Position container relative to chart element or its parent
  const parent = el.parentElement;
  if (parent) {
    const parentStyle = window.getComputedStyle(parent);
    if (parentStyle.position === 'static') {
      parent.classList.add('auragraph-relative-parent');
    }
    parent.appendChild(container);
  } else {
    document.body.appendChild(container);
  }

  detectedCharts.set(el, entry);
  notifyBackground();
}

/** Scan document for charts */
function scanPage(): void {
  injectStyles();

  // Find candidate elements
  const candidates: HTMLElement[] = Array.from(
    document.querySelectorAll<HTMLElement>(
      'canvas, svg, table, .highcharts-container, [_echarts_instance_], .plotly-graph-div',
    ),
  );

  for (const el of candidates) {
    // Avoid re-processing our own UI elements or nested children
    if (el.closest('.auragraph-control-bar') || el.closest('.auragraph-badge-container')) {
      continue;
    }

    if (canSonify(el)) {
      mountBadge(el);
    }
  }
}

/** Notify background service worker of detected charts count */
function notifyBackground(): void {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({
        type: 'AURAGRAPH_STATUS',
        count: detectedCharts.size,
        activeCount: Array.from(detectedCharts.values()).filter((c) => c.instance !== null).length,
      }).catch(() => {
        // Suppress message failure if popup/worker is inactive
      });
    }
  } catch {
    // Ignore runtime unavailable
  }
}

// ── Global Keyboard Shortcut (Alt + Shift + A) ──
document.addEventListener('keydown', (e: KeyboardEvent) => {
  if (e.altKey && e.shiftKey && e.code === 'KeyA') {
    e.preventDefault();
    // Sonify first detected chart or the currently focused one
    const first = detectedCharts.values().next().value;
    if (first) {
      activateChart(first);
    } else {
      scanPage();
      const afterScan = detectedCharts.values().next().value;
      if (afterScan) activateChart(afterScan);
    }
  }
});

// ── Listen for messages from Popup / Background ──
if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'GET_PAGE_STATUS') {
      sendResponse({
        count: detectedCharts.size,
        activeCount: Array.from(detectedCharts.values()).filter((c) => c.instance !== null).length,
      });
    } else if (message.type === 'SONIFY_ALL') {
      for (const entry of detectedCharts.values()) {
        activateChart(entry);
      }
      sendResponse({ success: true, count: detectedCharts.size });
    } else if (message.type === 'SCAN_NOW') {
      scanPage();
      sendResponse({ count: detectedCharts.size });
    }
    return true;
  });
}

// ── MutationObserver for Dynamic / SPA Content ──
let scanTimeout: number | null = null;
const observer = new MutationObserver(() => {
  if (scanTimeout) clearTimeout(scanTimeout);
  scanTimeout = window.setTimeout(() => {
    scanPage();
  }, 600);
});

// Run initial scan
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    scanPage();
    observer.observe(document.body, { childList: true, subtree: true });
  });
} else {
  scanPage();
  observer.observe(document.body, { childList: true, subtree: true });
}
