/**
 * @module extension/content
 * AuraGraph Content Script for Chrome / Edge Extension.
 *
 * Implements Stage 1 Dual Ingestion Pipeline:
 * - Path A: Native DOM Interception (Chart.js, ECharts, Highcharts, Plotly, SVG, Tables)
 * - Path B: Vision AI Fallback (Extracts numerical coordinates from static JPEG/PNG images via Cloud Proxy)
 */

import { AuraGraph, type AuraGraphInstance, type ChartModelInput } from '@auragraph/core';
import { attachControls } from '@auragraph/ui';
import { chartjsAdapter } from '@auragraph/adapter-chartjs';
import { echartsAdapter } from '@auragraph/adapter-echarts';
import { highchartsAdapter } from '@auragraph/adapter-highcharts';
import { plotlyAdapter } from '@auragraph/adapter-plotly';
import { svgAdapter } from '@auragraph/adapter-svg';
import { tableAdapter } from '@auragraph/adapter-table';

// ── Register all universal adapters for Path A ──
AuraGraph.register(chartjsAdapter);
AuraGraph.register(echartsAdapter);
AuraGraph.register(highchartsAdapter);
AuraGraph.register(plotlyAdapter);
AuraGraph.register(svgAdapter);
AuraGraph.register(tableAdapter);

const DEFAULT_PROXY_URL = 'http://localhost:8787';

interface DetectedItem {
  id: string;
  element: HTMLElement;
  badge: HTMLElement;
  instance: AuraGraphInstance | null;
  isImage: boolean;
}

const detectedItems: Map<HTMLElement, DetectedItem> = new Map();
let itemCounter = 0;

let autoPlayOverview = false;
let hasAutoPlayedChart = false;

async function initAutoPlayPref(): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const data = await chrome.storage.local.get(['autoPlayOverview']);
      if (typeof data.autoPlayOverview === 'boolean') {
        autoPlayOverview = data.autoPlayOverview;
      }
    } else {
      autoPlayOverview = localStorage.getItem('auragraph.autoPlayOverview') === 'true';
    }
  } catch {
    // Ignore
  }
}
void initAutoPlayPref();

if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.autoPlayOverview) {
      autoPlayOverview = !!changes.autoPlayOverview.newValue;
    }
  });
}

function tryAutoPlayOverview(instance: AuraGraphInstance, title?: string): void {
  if (!autoPlayOverview) return;
  if (hasAutoPlayedChart) return;
  hasAutoPlayedChart = true;

  console.log('[AuraGraph AutoPlay] Triggering overview on detected chart:', title);
  announceAssertive(`Auto-playing sound overview for detected chart: ${title || 'Chart'}. Press Escape to stop.`);

  const startPlay = () => {
    instance.playOverview().catch((err) => {
      console.log('[AuraGraph AutoPlay] AudioContext requires user gesture:', err);
      const unlockAndPlay = () => {
        instance.playOverview().catch(() => {});
        window.removeEventListener('click', unlockAndPlay, true);
        window.removeEventListener('keydown', unlockAndPlay, true);
      };
      window.addEventListener('click', unlockAndPlay, true);
      window.addEventListener('keydown', unlockAndPlay, true);
    });
  };

  setTimeout(startPlay, 450);
}

async function getProxyUrl(): Promise<string> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const data = await chrome.storage.local.get(['proxyUrl']);
      return data.proxyUrl || DEFAULT_PROXY_URL;
    }
  } catch {
    // Ignore
  }
  return DEFAULT_PROXY_URL;
}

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
      color: #F2619C !important;
      font-size: 12px !important;
      font-weight: 600 !important;
      border-radius: 9999px !important;
      border: 1px solid rgba(242, 97, 156, 0.4) !important;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4), 0 0 8px rgba(242, 97, 156, 0.2) !important;
      cursor: pointer !important;
      transition: all 0.2s ease !important;
      user-select: none !important;
    }
    .auragraph-sonify-badge.ai-badge {
      color: #E7BEF8 !important;
      border-color: rgba(231, 190, 248, 0.5) !important;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4), 0 0 8px rgba(231, 190, 248, 0.25) !important;
    }
    .auragraph-sonify-badge:hover,
    .auragraph-sonify-badge:focus-visible {
      background: #0f172a !important;
      transform: translateY(-1px) scale(1.02) !important;
      outline: 2px solid #F2619C !important;
      outline-offset: 2px !important;
    }
    .auragraph-sonify-badge.ai-badge:hover {
      border-color: #E7BEF8 !important;
      box-shadow: 0 4px 20px rgba(231, 190, 248, 0.5) !important;
      outline-color: #E7BEF8 !important;
    }
    .auragraph-sonify-badge.active {
      background: rgba(242, 97, 156, 0.25) !important;
      border-color: #F2619C !important;
      color: #ffffff !important;
      box-shadow: 0 0 12px rgba(242, 97, 156, 0.4) !important;
    }
    .auragraph-sonify-badge.loading {
      background: rgba(30, 41, 59, 0.95) !important;
      color: #EDE986 !important;
      border-color: rgba(237, 233, 134, 0.4) !important;
      cursor: wait !important;
    }
    .auragraph-relative-parent {
      position: relative !important;
    }
  `;
  document.head.appendChild(styleEl);
}

/** Check if a DOM element can be sonified by native Path A adapters */
function canSonifyDom(el: HTMLElement): boolean {
  if (el.closest('button, nav, header, footer, [role="button"], [role="navigation"]')) {
    return false;
  }

  const rect = el.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0 && (rect.width < 120 || rect.height < 60)) {
    return false;
  }

  if (chartjsAdapter.detect(el)) return true;
  if (echartsAdapter.detect(el)) return true;
  if (highchartsAdapter.detect(el)) return true;
  if (plotlyAdapter.detect(el)) return true;

  if (svgAdapter.detect(el)) {
    try {
      const model = svgAdapter.extract(el);
      if (model && !(model instanceof Promise) && Array.isArray(model.series) && model.series.length > 0) {
        const firstPts = model.series[0]?.points;
        if (Array.isArray(firstPts) && firstPts.length >= 2) {
          const hasNumeric = firstPts.some((p) => typeof p.y === 'number' && Number.isFinite(p.y));
          if (hasNumeric) return true;
        }
      }
    } catch {
      // Continue
    }
  }

  if (tableAdapter.detect(el)) {
    try {
      const model = tableAdapter.extract(el);
      if (model && !(model instanceof Promise) && Array.isArray(model.series) && model.series.length > 0) {
        const firstPts = model.series[0]?.points;
        if (Array.isArray(firstPts) && firstPts.length >= 2) {
          const hasNumeric = firstPts.some((p) => typeof p.y === 'number' && Number.isFinite(p.y));
          if (hasNumeric) return true;
        }
      }
    } catch {
      // Continue
    }
  }

  return false;
}

/** Check if an <img> tag is a candidate chart for Path B (Vision AI) */
function isChartImage(img: HTMLImageElement): boolean {
  if (img.closest('button, nav, [role="button"], .avatar, .profile, header, footer')) {
    return false;
  }

  const rect = img.getBoundingClientRect();
  const width = rect.width || img.naturalWidth || img.width;
  const height = rect.height || img.naturalHeight || img.height;

  // Must have substantial dimensions (not an icon, banner strip, or tracking pixel)
  if (width < 180 || height < 120) return false;

  // Check text hints in alt, title, src, or class
  const descriptor = `${img.alt} ${img.title} ${img.src} ${img.className} ${img.parentElement?.textContent || ''}`.toLowerCase();
  const chartKeywords = [
    'chart',
    'graph',
    'plot',
    'reserve',
    'trend',
    'rate',
    'inflation',
    'gdp',
    'sales',
    'statistic',
    'metric',
    'covid',
    'comparison',
    'distribution',
    'growth',
    'survey',
  ];

  const hasKeyword = chartKeywords.some((kw) => descriptor.includes(kw));
  // On Google Images or image viewer cards, all prominent images are chart search results
  const isImageSearch = window.location.hostname.includes('google.') && window.location.search.includes('udm=2');

  return hasKeyword || isImageSearch;
}

/** Convert image to base64 string via canvas with optimization */
function imageToBase64(img: HTMLImageElement): { data: string; mimeType: string } | null {
  try {
    // If the image already has a data URI source (e.g. Google Images preview), extract directly
    const src = img.currentSrc || img.src;
    if (src && src.startsWith('data:')) {
      const parts = src.split(',');
      const match = parts[0]?.match(/:(.*?);/);
      return { data: parts[1] || '', mimeType: match?.[1] || 'image/png' };
    }

    const canvas = document.createElement('canvas');
    let width = img.naturalWidth || img.width || 600;
    let height = img.naturalHeight || img.height || 400;

    // Cap dimensions to 1024 to keep payload lightweight and fast
    const maxDim = 1024;
    if (width > maxDim || height > maxDim) {
      if (width > height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);

    // Prefer JPEG 0.85 for photographic/raster charts to keep size small (~50-80KB)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const parts = dataUrl.split(',');
    return { data: parts[1] || '', mimeType: 'image/jpeg' };
  } catch {
    // Canvas tainted by CORS, will fall back to sending imageUrl
    return null;
  }
}

/** Execute Path B: Call Vision AI server to extract chart data from image */
async function sonifyImageWithAi(entry: DetectedItem, srcUrlOverride?: string): Promise<void> {
  const img = entry.element as HTMLImageElement;
  if (entry.instance) {
    const appEl = img.parentElement?.querySelector('[role="application"]') as HTMLElement;
    appEl?.focus();
    return;
  }

  const originalBadgeHtml = entry.badge.innerHTML;
  entry.badge.classList.add('loading');
  entry.badge.innerHTML = `<span>⏳</span><span>Scanning with Vision AI...</span>`;

  try {
    const proxyUrl = await getProxyUrl();
    const base64Info = imageToBase64(img);
    const targetUrl = srcUrlOverride || img.currentSrc || img.src;

    // Route through background service worker to avoid mixed-content blocks
    // (content script on HTTPS page can't fetch HTTP localhost directly)
    const json = await new Promise<{ success: boolean; data: ChartModelInput; error?: string }>((resolve, reject) => {
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage(
          {
            type: 'VISION_AI_SCAN',
            proxyUrl,
            imageBase64: base64Info?.data,
            mimeType: base64Info?.mimeType,
            imageUrl: base64Info ? undefined : targetUrl,
          },
          (response) => {
            if (chrome.runtime.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
            } else if (!response) {
              reject(new Error('No response from background worker'));
            } else {
              resolve(response);
            }
          },
        );
      } else {
        // Fallback to direct fetch (e.g. testing environment or standalone web context)
        fetch(`${proxyUrl}/api/scan-chart`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64Info?.data,
            mimeType: base64Info?.mimeType,
            imageUrl: base64Info ? undefined : targetUrl,
          }),
        })
          .then((res) => {
            if (!res.ok) throw new Error(`Server returned HTTP ${res.status}`);
            return res.json();
          })
          .then(resolve)
          .catch(reject);
      }
    });

    if (!json.success || !json.data) {
      throw new Error(json.error || 'Failed to extract chart data from image');
    }

    // Attach AuraGraph with the AI-extracted chart model
    const instance = AuraGraph.attach(img, { data: json.data });
    entry.instance = instance;
    attachControls(instance);

    // Update badge state
    entry.badge.classList.remove('loading');
    entry.badge.classList.add('active');
    entry.badge.innerHTML = `<span>🎧</span><span>AI Active · Press Space</span>`;
    entry.badge.setAttribute('aria-pressed', 'true');

    // Announce to screen reader
    announceAssertive(`AuraGraph attached to image chart: ${json.data.title}. Press Space to play overview, or arrow keys to step.`);
    notifyBackground();
    tryAutoPlayOverview(instance, json.data.title);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[AuraGraph Vision AI] Error:', msg);
    entry.badge.classList.remove('loading');
    entry.badge.innerHTML = `<span>⚠️</span><span>AI Scan Failed</span>`;
    entry.badge.title = msg;
    setTimeout(() => {
      entry.badge.innerHTML = originalBadgeHtml;
    }, 4000);
  }
}

/** Attach AuraGraph to a target Path A chart element */
function activateDomChart(entry: DetectedItem): void {
  if (entry.instance) {
    const appEl = entry.element.parentElement?.querySelector('[role="application"]') as HTMLElement;
    appEl?.focus();
    return;
  }

  try {
    const instance = AuraGraph.attach(entry.element);
    entry.instance = instance;
    attachControls(instance);

    entry.badge.classList.add('active');
    entry.badge.innerHTML = `<span>🎧</span><span>Active · Press Space</span>`;
    entry.badge.setAttribute('aria-pressed', 'true');

    announceAssertive('AuraGraph attached to chart. Press Space to play overview, L for landmarks, or arrow keys to step.');
    notifyBackground();
    tryAutoPlayOverview(instance, instance.model.title);
  } catch (err) {
    console.warn('[AuraGraph Extension] Failed to attach:', err);
    entry.badge.textContent = '⚠️ Could not sonify';
  }
}

function announceAssertive(text: string): void {
  const srAlert = document.createElement('div');
  srAlert.setAttribute('role', 'alert');
  srAlert.setAttribute('aria-live', 'assertive');
  srAlert.style.position = 'absolute';
  srAlert.style.left = '-9999px';
  srAlert.textContent = text;
  document.body.appendChild(srAlert);
  setTimeout(() => srAlert.remove(), 4000);
}

/** Mount badge on element */
function mountBadge(el: HTMLElement, isImage: boolean): void {
  if (detectedItems.has(el)) return;

  const itemId = `auragraph-item-${++itemCounter}`;
  const container = document.createElement('div');
  container.className = 'auragraph-badge-container';

  const badge = document.createElement('button');
  badge.type = 'button';
  badge.className = `auragraph-sonify-badge ${isImage ? 'ai-badge' : ''}`;
  badge.setAttribute('aria-label', isImage ? 'Sonify this chart image with Vision AI' : 'Sonify this chart with AuraGraph');
  badge.innerHTML = isImage
    ? `<span>🖼️</span><span>Sonify Image (AI)</span>`
    : `<span>🎧</span><span>Sonify Chart</span>`;

  const entry: DetectedItem = {
    id: itemId,
    element: el,
    badge,
    instance: null,
    isImage,
  };

  // Prevent clicks from propagating to parent <a> tags (critical for Google Images etc.)
  container.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  });
  container.addEventListener('mousedown', (e) => {
    e.stopPropagation();
  });
  container.addEventListener('mouseup', (e) => {
    e.stopPropagation();
  });

  badge.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (isImage) {
      sonifyImageWithAi(entry);
    } else {
      activateDomChart(entry);
    }
  });

  container.appendChild(badge);

  const parent = el.parentElement;
  if (parent) {
    const parentStyle = window.getComputedStyle(parent);
    if (!parentStyle.position || parentStyle.position === 'static') {
      parent.classList.add('auragraph-relative-parent');
    }
    parent.appendChild(container);
  } else {
    document.body.appendChild(container);
  }

  detectedItems.set(el, entry);
  notifyBackground();
}

/** Scan document for both Path A charts and Path B chart images */
function scanPage(): void {
  injectStyles();

  // 1. Path A: Native DOM charts
  const domCandidates: HTMLElement[] = Array.from(
    document.querySelectorAll<HTMLElement>(
      'canvas, svg, table, .highcharts-container, [_echarts_instance_], .plotly-graph-div',
    ),
  );

  for (const el of domCandidates) {
    if (el.closest('.auragraph-control-bar') || el.closest('.auragraph-badge-container')) {
      continue;
    }
    if (canSonifyDom(el)) {
      mountBadge(el, false);
      if (autoPlayOverview && !hasAutoPlayedChart) {
        const entry = detectedItems.get(el);
        if (entry && !entry.instance) {
          activateDomChart(entry);
        }
      }
    }
  }

  // 2. Path B: Static Image charts
  const imgCandidates: HTMLImageElement[] = Array.from(document.querySelectorAll<HTMLImageElement>('img'));
  for (const img of imgCandidates) {
    if (img.closest('.auragraph-control-bar') || img.closest('.auragraph-badge-container')) {
      continue;
    }
    if (isChartImage(img)) {
      mountBadge(img, true);
    }
  }
}

/** Notify background service worker of detected charts count */
function notifyBackground(): void {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage(
        {
          type: 'AURAGRAPH_STATUS',
          count: detectedItems.size,
          activeCount: Array.from(detectedItems.values()).filter((c) => c.instance !== null).length,
        },
        () => {
          if (chrome.runtime.lastError) {
            // Service worker asleep or tab disconnected; safely ignore
          }
        }
      );
    }
  } catch {
    // Ignore runtime unavailable
  }
}

// ── Global Keyboard Shortcut (Alt + Shift + A) ──
document.addEventListener('keydown', (e: KeyboardEvent) => {
  if (e.altKey && e.shiftKey && e.code === 'KeyA') {
    e.preventDefault();
    const first = detectedItems.values().next().value;
    if (first) {
      if (first.isImage) {
        sonifyImageWithAi(first);
      } else {
        activateDomChart(first);
      }
    } else {
      scanPage();
      const after = detectedItems.values().next().value;
      if (after) {
        if (after.isImage) sonifyImageWithAi(after);
        else activateDomChart(after);
      }
    }
  }
});

// ── Listen for messages from Popup / Background ──
if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'GET_PAGE_STATUS') {
      sendResponse({
        count: detectedItems.size,
        activeCount: Array.from(detectedItems.values()).filter((c) => c.instance !== null).length,
      });
      return false;
    } else if (message.type === 'SET_AUTOPLAY') {
      autoPlayOverview = !!message.enabled;
      try {
        localStorage.setItem('auragraph.autoPlayOverview', String(autoPlayOverview));
      } catch {}
      if (autoPlayOverview && !hasAutoPlayedChart) {
        const firstActive = Array.from(detectedItems.values()).find((i) => i.instance !== null);
        if (firstActive?.instance) {
          tryAutoPlayOverview(firstActive.instance, firstActive.instance.model.title);
        } else {
          const firstDom = Array.from(detectedItems.values()).find((i) => !i.isImage);
          if (firstDom) activateDomChart(firstDom);
        }
      }
      sendResponse({ success: true, autoPlayOverview });
      return false;
    } else if (message.type === 'SONIFY_ALL') {
      for (const entry of detectedItems.values()) {
        if (entry.isImage) sonifyImageWithAi(entry);
        else activateDomChart(entry);
      }
      sendResponse({ success: true, count: detectedItems.size });
      return false;
    } else if (message.type === 'SONIFY_IMAGE_CLICKED') {
      // Find the image with matching srcUrl
      const src = message.srcUrl;
      let targetEntry: DetectedItem | undefined;
      for (const entry of detectedItems.values()) {
        if ((entry.element as HTMLImageElement).src === src || (entry.element as HTMLImageElement).currentSrc === src) {
          targetEntry = entry;
          break;
        }
      }
      if (targetEntry) {
        sonifyImageWithAi(targetEntry, src);
      } else {
        // Find by DOM query
        const img = document.querySelector<HTMLImageElement>(`img[src="${src}"]`);
        if (img) {
          mountBadge(img, true);
          const newEntry = detectedItems.get(img);
          if (newEntry) sonifyImageWithAi(newEntry, src);
        }
      }
      sendResponse({ success: true });
      return false;
    } else if (message.type === 'SCAN_NOW') {
      scanPage();
      sendResponse({ count: detectedItems.size });
      return false;
    }
    return false;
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

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    scanPage();
    observer.observe(document.body, { childList: true, subtree: true });
  });
} else {
  scanPage();
  observer.observe(document.body, { childList: true, subtree: true });
}

export {
  canSonifyDom,
  isChartImage,
  imageToBase64,
  mountBadge,
  scanPage,
  activateDomChart,
  sonifyImageWithAi,
  detectedItems,
  getProxyUrl,
  DEFAULT_PROXY_URL,
};

