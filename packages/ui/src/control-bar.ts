/**
 * @module ui/control-bar
 * Shadow DOM Control Bar component for AuraGraph.
 * Mounts accessible buttons, series pills, speed slider, and live announcement mirror (ADR-004).
 */

import type { AuraGraphInstance, PointFocusEvent, TierChangeEvent } from '@auragraph/core';
import { UI_STYLES } from './styles.js';
import { showHelpDialog } from './help-dialog.js';
import { showSettingsDialog } from './settings-dialog.js';

export interface UIControlBarOptions {
  /**
   * Container element where the UI host should be appended.
   * If omitted, inserts directly after the chart container.
   */
  container?: HTMLElement;
  /**
   * Whether to show the live mirror bar (default true).
   */
  showMirror?: boolean;
}

export interface AuraGraphUIHandle {
  readonly host: HTMLElement;
  readonly shadowRoot: ShadowRoot;
  unmount: () => void;
}

export function mountControlBar(
  instance: AuraGraphInstance,
  options?: UIControlBarOptions,
): AuraGraphUIHandle {
  const host = document.createElement('div');
  host.className = 'auragraph-ui-host';

  // Prevent ALL click events from propagating to parent <a> tags
  // (critical when the control bar is mounted inside anchor-wrapped images, e.g. Google Images)
  host.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  host.addEventListener('mousedown', (e) => {
    e.stopPropagation();
  });
  host.addEventListener('mouseup', (e) => {
    e.stopPropagation();
  });
  host.addEventListener('keydown', (e) => {
    // Prevent Space/Enter from triggering parent anchor navigation
    if ((e as KeyboardEvent).key === ' ' || (e as KeyboardEvent).key === 'Enter') {
      e.stopPropagation();
    }
  });

  const shadow = host.attachShadow({ mode: 'open' });

  // 1. Inject Styles
  const styleEl = document.createElement('style');
  styleEl.textContent = UI_STYLES;
  shadow.appendChild(styleEl);

  // 2. Build DOM Shell
  const model = instance.model;
  const provenance = instance.provenance;
  const prefs = instance.preferences;

  const bar = document.createElement('div');
  bar.className = 'ag-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'AuraGraph Sonification Controls');

  const provenanceLabel = provenance.adapter
    ? `Source: ${provenance.adapter} · ${Math.round(provenance.confidence * 100)}% confidence`
    : 'AuraGraph Active';

  bar.innerHTML = /* html */ `
    <!-- Top Header -->
    <div class="ag-header">
      <div class="ag-brand">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
        </svg>
        <span>AuraGraph Controls</span>
      </div>
      <div class="ag-header-tools">
        <button type="button" class="ag-btn ag-btn-icon ag-btn-help" title="Keyboard Shortcuts (?)" aria-label="Keyboard Shortcuts">
          ?
        </button>
        <button type="button" class="ag-btn ag-btn-icon ag-btn-settings" title="Audio & Voice Settings" aria-label="Audio and Voice Settings">
          ⚙
        </button>
      </div>
    </div>

    <!-- Main Toolbar -->
    <div class="ag-toolbar">
      <button type="button" class="ag-btn ag-btn-primary ag-btn-play" aria-label="Tier 1: Play pure-sound overview (Space)">
        ▶ Overview
      </button>
      <button type="button" class="ag-btn ag-btn-secondary ag-btn-digest ag-btn-marks" aria-label="Tier 2: Shape and landmark voice digest (S)">
        📝 Shape
      </button>
      <button type="button" class="ag-btn ag-btn-secondary ag-btn-details" aria-label="Tier 3: Detailed coordinate description (D)">
        📊 Details
      </button>
      <button type="button" class="ag-btn ag-btn-danger ag-btn-stop" aria-label="Stop audio (Escape)">
        ⏹ Stop
      </button>
      <button type="button" class="ag-btn ag-btn-prev" aria-label="Step to previous data point (Left Arrow)">
        ◀ Prev
      </button>
      <button type="button" class="ag-btn ag-btn-next" aria-label="Step to next data point (Right Arrow)">
        Next ▶
      </button>
      <button type="button" class="ag-btn ag-btn-table" aria-label="Toggle accessible data table (T)">
        ▤ Data Table
      </button>
      <button type="button" class="ag-btn ag-btn-autoplay" aria-label="Toggle auto-play overview on chart detection" aria-pressed="false" title="Auto-play overview when a chart is detected">
        ⚡ Auto-Play: Off
      </button>

      <!-- Speed Control -->
      <div class="ag-speed-group">
        <label for="ag-bar-speed" class="ag-speed-label">Speed:</label>
        <input
          type="range"
          id="ag-bar-speed"
          class="ag-speed-slider"
          min="0.5"
          max="3.0"
          step="0.25"
          value="${prefs.audio.speed}"
          aria-label="Audio playback speed"
        />
        <span class="ag-speed-badge">${prefs.audio.speed.toFixed(2)}x</span>
      </div>
    </div>

    <!-- Series Selector -->
    <div class="ag-series-bar">
      <span class="ag-series-label">Series:</span>
      <button type="button" class="ag-btn ag-btn-pill ag-series-pill active" data-series="-1">
        All
      </button>
      ${model.series
        .map(
          (s, idx) => /* html */ `
        <button type="button" class="ag-btn ag-btn-pill ag-series-pill" data-series="${idx}">
          (${idx + 1}) ${s.name}
        </button>
      `,
        )
        .join('')}
    </div>

    <!-- Live Announcement Mirror & Provenance -->
    <div class="ag-mirror" aria-live="off">
      <div class="ag-mirror-text">
        Ready · <strong>Space</strong> for sound overview · <strong>S</strong> for shape digest · <strong>D</strong> for details · <strong>Arrows</strong> to navigate
      </div>
      <div class="ag-provenance-badge">
        ${provenanceLabel}
      </div>
    </div>
  `;

  shadow.appendChild(bar);

  // 3. Query Elements
  const playBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-play')!;
  const digestBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-digest')!;
  const detailsBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-details')!;
  const prevBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-prev');
  const nextBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-next');
  const stopBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-stop')!;
  const tableBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-table')!;
  const helpBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-help')!;
  const settingsBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-settings')!;
  const speedSlider = shadow.querySelector<HTMLInputElement>('.ag-speed-slider')!;
  const speedBadge = shadow.querySelector<HTMLElement>('.ag-speed-badge')!;
  const mirrorText = shadow.querySelector<HTMLElement>('.ag-mirror-text')!;
  const seriesPills = shadow.querySelectorAll<HTMLButtonElement>('.ag-series-pill');

  // 4. Wire Action Listeners
  playBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (instance.status === 'playing') {
      instance.pause();
    } else {
      void instance.playOverview();
    }
  });

  // Tier 2: Shape Voice Explanation
  digestBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    mirrorText.innerHTML = 'Speaking curve shape explanation...';
    void instance.playDigest();
  });

  // Tier 3: Detailed Coordinate & Statistical Description
  detailsBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    mirrorText.innerHTML = 'Speaking detailed coordinates & statistics...';
    instance.speakDetailedSummary();
  });

  prevBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    instance.previous();
  });

  nextBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    instance.next();
  });

  stopBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    instance.stop();
  });

  tableBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const table = instance.getTable();
    const isHidden = table.hasAttribute('hidden') || table.style.display === 'none';
    if (isHidden) {
      table.removeAttribute('hidden');
      table.style.display = 'table';
      mirrorText.innerHTML = 'Accessible data table visible.';
    } else {
      table.setAttribute('hidden', '');
      table.style.display = 'none';
      mirrorText.innerHTML = 'Data table hidden.';
    }
  });

  const autoPlayBtn = shadow.querySelector<HTMLButtonElement>('.ag-btn-autoplay');
  let isAutoPlay = false;
  try {
    isAutoPlay = localStorage.getItem('auragraph.autoPlayOverview') === 'true';
  } catch {}

  const syncAutoPlayUI = () => {
    if (!autoPlayBtn) return;
    if (isAutoPlay) {
      autoPlayBtn.classList.add('active');
      autoPlayBtn.setAttribute('aria-pressed', 'true');
      autoPlayBtn.innerHTML = '⚡ Auto-Play: On';
    } else {
      autoPlayBtn.classList.remove('active');
      autoPlayBtn.setAttribute('aria-pressed', 'false');
      autoPlayBtn.innerHTML = '⚡ Auto-Play: Off';
    }
  };
  syncAutoPlayUI();

  const gChrome = (globalThis as unknown as { chrome?: { storage?: { local?: { get: (keys: string[], cb: (res: Record<string, unknown>) => void) => void; set: (data: Record<string, unknown>) => void } } } }).chrome;
  if (gChrome?.storage?.local) {
    gChrome.storage.local.get(['autoPlayOverview'], (res) => {
      if (typeof res?.autoPlayOverview === 'boolean') {
        isAutoPlay = res.autoPlayOverview;
        syncAutoPlayUI();
      }
    });
  }

  autoPlayBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    isAutoPlay = !isAutoPlay;
    try {
      localStorage.setItem('auragraph.autoPlayOverview', String(isAutoPlay));
      if (gChrome?.storage?.local) {
        gChrome.storage.local.set({ autoPlayOverview: isAutoPlay });
      }
    } catch {}
    syncAutoPlayUI();
    mirrorText.innerHTML = isAutoPlay
      ? '⚡ Auto-play enabled: sound overview will play automatically on chart detection.'
      : 'Auto-play disabled.';
  });

  helpBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    showHelpDialog(shadow, helpBtn);
  });

  settingsBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    showSettingsDialog(shadow, instance, settingsBtn);
  });

  speedSlider.addEventListener('input', () => {
    const newSpeed = Number(speedSlider.value);
    speedBadge.textContent = `${newSpeed.toFixed(2)}x`;
    instance.updatePreferences({ audio: { speed: newSpeed } });
  });

  seriesPills.forEach((pill) => {
    pill.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      seriesPills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      const sIndex = Number(pill.getAttribute('data-series'));
      if (sIndex < 0) {
        instance.soloSeries(null);
      } else {
        instance.soloSeries(sIndex);
      }
    });
  });

  // 5. Subscribe to Instance Events
  const unsubs: Array<() => void> = [];

  unsubs.push(
    instance.on('tierchange', (ev: TierChangeEvent) => {
      if (ev.to === 1) {
        playBtn.textContent = '⏸ Pause';
        playBtn.setAttribute('aria-label', 'Pause overview');
        mirrorText.innerHTML = 'Playing continuous overview...';
      } else {
        playBtn.textContent = '▶ Overview';
        playBtn.setAttribute('aria-label', 'Play continuous audio overview (Space)');
      }
    }),
  );

  unsubs.push(
    instance.on('playbackend', () => {
      playBtn.textContent = '▶ Overview';
      playBtn.setAttribute('aria-label', 'Play continuous audio overview (Space)');
      mirrorText.innerHTML = 'Playback complete.';
    }),
  );

  unsubs.push(
    instance.on('pointfocus', (ev: PointFocusEvent) => {
      const s = instance.model.series[ev.seriesIndex];
      const seriesName = s ? s.name : `Series ${ev.seriesIndex + 1}`;
      const yVal = ev.point.y !== null ? `${ev.point.y}` : 'No data';
      const landmarkTag = ev.landmark
        ? ` <strong>[${ev.landmark.type.toUpperCase()}]</strong>`
        : '';

      mirrorText.innerHTML = `Point ${ev.pointIndex + 1}/${s?.points.length ?? 0} · <strong>${ev.point.x}</strong>: ${yVal} (${seriesName})${landmarkTag}`;
    }),
  );

  // 6. Mount into Container or after Target
  if (options?.container) {
    options.container.appendChild(host);
  } else {
    const target = instance.target;
    if (target.parentElement) {
      target.parentElement.insertBefore(host, target.nextSibling);
    } else {
      document.body.appendChild(host);
    }
  }

  return {
    host,
    shadowRoot: shadow,
    unmount: () => {
      unsubs.forEach((fn) => fn());
      host.remove();
    },
  };
}
