/**
 * @module ui/settings-dialog
 * Accessible Settings Modal Dialog for AuraGraph.
 * Provides controls for audio volume, speed, scale, drone, speech mode, and verbosity.
 */

import type { AuraGraphInstance, ScaleType, SpeechMode, Verbosity, MultiSeriesMode } from '@auragraph/core';

export function showSettingsDialog(
  container: HTMLElement | ShadowRoot,
  instance: AuraGraphInstance,
  returnFocusEl?: HTMLElement | null,
): void {
  // Remove existing
  const existing = container.querySelector('.ag-settings-backdrop');
  if (existing) existing.remove();

  const currentPrefs = instance.preferences;

  const backdrop = document.createElement('div');
  backdrop.className = 'ag-dialog-backdrop ag-settings-backdrop';
  backdrop.setAttribute('role', 'presentation');

  backdrop.innerHTML = /* html */ `
    <div
      class="ag-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ag-settings-title"
      tabindex="-1"
    >
      <div class="ag-dialog-header">
        <h2 id="ag-settings-title" class="ag-dialog-title">Audio & Accessibility Settings</h2>
        <button type="button" class="ag-btn ag-btn-icon ag-close-btn" aria-label="Close settings dialog">
          ✕
        </button>
      </div>

      <div class="ag-dialog-body">
        <!-- Volume -->
        <div class="ag-form-row">
          <label for="ag-opt-volume" class="ag-form-label">Master Volume</label>
          <div class="ag-form-control">
            <input
              type="range"
              id="ag-opt-volume"
              class="ag-speed-slider"
              min="0"
              max="1"
              step="0.05"
              value="${currentPrefs.audio.volume}"
              style="width: 140px;"
            />
            <span id="ag-volume-val" class="ag-speed-badge">
              ${Math.round(currentPrefs.audio.volume * 100)}%
            </span>
          </div>
        </div>

        <!-- Volume Calibration Tone (AG-61) -->
        <div class="ag-form-row">
          <label class="ag-form-label">Volume Calibration</label>
          <div class="ag-form-desc">Plays a 440 Hz reference tone at current volume for hearing safety check.</div>
          <button type="button" id="ag-btn-calibrate" class="ag-btn" style="align-self: flex-start; margin-top: 4px;">
            🔊 Play Calibration Tone
          </button>
        </div>

        <!-- Speed -->
        <div class="ag-form-row">
          <label for="ag-opt-speed" class="ag-form-label">Playback Speed</label>
          <div class="ag-form-control">
            <input
              type="range"
              id="ag-opt-speed"
              class="ag-speed-slider"
              min="0.5"
              max="3.0"
              step="0.25"
              value="${currentPrefs.audio.speed}"
              style="width: 140px;"
            />
            <span id="ag-speed-val" class="ag-speed-badge">
              ${currentPrefs.audio.speed.toFixed(2)}x
            </span>
          </div>
        </div>

        <!-- Musical Scale -->
        <div class="ag-form-row">
          <label for="ag-opt-scale" class="ag-form-label">Pitch Scale Snapping</label>
          <div class="ag-form-desc">Controls which musical intervals pitch values are quantized to.</div>
          <select id="ag-opt-scale" class="ag-select">
            <option value="pentatonic" ${currentPrefs.audio.scale === 'pentatonic' ? 'selected' : ''}>
              Pentatonic (Harmonious & Consonant · Recommended)
            </option>
            <option value="diatonic" ${currentPrefs.audio.scale === 'diatonic' ? 'selected' : ''}>
              Diatonic (7-tone natural scale)
            </option>
            <option value="chromatic" ${currentPrefs.audio.scale === 'chromatic' ? 'selected' : ''}>
              Chromatic (All 12 semitones · High precision)
            </option>
          </select>
        </div>

        <!-- Multi-series Mode (AG-54) -->
        <div class="ag-form-row">
          <label for="ag-opt-multiseries" class="ag-form-label">Multi-Series Playback Mode</label>
          <div class="ag-form-desc">Defines how multiple data series are sonified during Tier 1 overview.</div>
          <select id="ag-opt-multiseries" class="ag-select">
            <option value="solo" ${currentPrefs.audio.multiSeriesMode === 'solo' ? 'selected' : ''}>
              Solo (Play active series only)
            </option>
            <option value="interleaved" ${currentPrefs.audio.multiSeriesMode === 'interleaved' ? 'selected' : ''}>
              Interleaved (Alternate data points across series)
            </option>
            <option value="concurrent" ${currentPrefs.audio.multiSeriesMode === 'concurrent' ? 'selected' : ''}>
              Concurrent (Simultaneous polyphonic playback, max 3 series)
            </option>
          </select>
        </div>

        <!-- Speech Mode -->
        <div class="ag-form-row">
          <label for="ag-opt-speech-mode" class="ag-form-label">Screen Reader Output Mode</label>
          <select id="ag-opt-speech-mode" class="ag-select">
            <option value="auto" ${currentPrefs.speech.mode === 'auto' ? 'selected' : ''}>
              Auto (Detect Screen Reader)
            </option>
            <option value="screen-reader" ${currentPrefs.speech.mode === 'screen-reader' ? 'selected' : ''}>
              Screen Reader Mode (Native Focus Voice)
            </option>
            <option value="standalone" ${currentPrefs.speech.mode === 'standalone' ? 'selected' : ''}>
              Standalone Mode (Self-Voiced for sighted/low-vision)
            </option>
          </select>
        </div>

        <!-- Speech Verbosity -->
        <div class="ag-form-row">
          <label for="ag-opt-verbosity" class="ag-form-label">Speech Verbosity</label>
          <select id="ag-opt-verbosity" class="ag-select">
            <option value="terse" ${currentPrefs.speech.verbosity === 'terse' ? 'selected' : ''}>
              Terse (Value and landmark only)
            </option>
            <option value="normal" ${currentPrefs.speech.verbosity === 'normal' ? 'selected' : ''}>
              Normal (X label, Y value, landmarks)
            </option>
            <option value="verbose" ${currentPrefs.speech.verbosity === 'verbose' ? 'selected' : ''}>
              Verbose (Full series name, X, Y, and delta)
            </option>
          </select>
        </div>

        <!-- Audio Options Toggles -->
        <div class="ag-form-row" style="gap: 12px; margin-top: 4px;">
          <label class="ag-checkbox-label">
            <input
              type="checkbox"
              id="ag-opt-drone"
              class="ag-checkbox"
              ${currentPrefs.audio.referenceDrone ? 'checked' : ''}
            />
            <span><strong>Continuous Reference Drone</strong> (Grounds baseline pitch)</span>
          </label>

          <label class="ag-checkbox-label">
            <input
              type="checkbox"
              id="ag-opt-monosafe"
              class="ag-checkbox"
              ${currentPrefs.audio.monoSafe ? 'checked' : ''}
            />
            <span><strong>Mono-Safe Audio</strong> (Disables stereo panning for single-earphone users)</span>
          </label>

          <label class="ag-checkbox-label">
            <input
              type="checkbox"
              id="ag-opt-calm"
              class="ag-checkbox"
              ${currentPrefs.audio.calmMode ? 'checked' : ''}
            />
            <span><strong>Calm Mode</strong> (Muted high frequencies for sensory comfort)</span>
          </label>

          <label class="ag-checkbox-label">
            <input
              type="checkbox"
              id="ag-opt-autoplay"
              class="ag-checkbox"
            />
            <span><strong>⚡ Auto-Play on Detection</strong> (Automatically plays sound overview when a chart is detected)</span>
          </label>
        </div>
      </div>

      <div class="ag-dialog-footer">
        <button type="button" class="ag-btn ag-btn-primary ag-save-btn">
          Save Settings
        </button>
      </div>
    </div>
  `;

  container.appendChild(backdrop);

  const closeBtn = backdrop.querySelector<HTMLButtonElement>('.ag-close-btn');
  const saveBtn = backdrop.querySelector<HTMLButtonElement>('.ag-save-btn');
  const volumeSlider = backdrop.querySelector<HTMLInputElement>('#ag-opt-volume');
  const volumeVal = backdrop.querySelector<HTMLElement>('#ag-volume-val');
  const speedSlider = backdrop.querySelector<HTMLInputElement>('#ag-opt-speed');
  const speedVal = backdrop.querySelector<HTMLElement>('#ag-speed-val');
  const calibrateBtn = backdrop.querySelector<HTMLButtonElement>('#ag-btn-calibrate');
  const scaleSelect = backdrop.querySelector<HTMLSelectElement>('#ag-opt-scale');
  const multiSeriesSelect = backdrop.querySelector<HTMLSelectElement>('#ag-opt-multiseries');
  const speechModeSelect = backdrop.querySelector<HTMLSelectElement>('#ag-opt-speech-mode');
  const verbositySelect = backdrop.querySelector<HTMLSelectElement>('#ag-opt-verbosity');
  const droneCheck = backdrop.querySelector<HTMLInputElement>('#ag-opt-drone');
  const monoSafeCheck = backdrop.querySelector<HTMLInputElement>('#ag-opt-monosafe');
  const calmCheck = backdrop.querySelector<HTMLInputElement>('#ag-opt-calm');
  const autoPlayCheck = backdrop.querySelector<HTMLInputElement>('#ag-opt-autoplay');

  if (autoPlayCheck) {
    try {
      autoPlayCheck.checked = localStorage.getItem('auragraph.autoPlayOverview') === 'true';
    } catch {}
    const gChrome = (globalThis as unknown as { chrome?: { storage?: { local?: { get: (keys: string[], cb: (res: Record<string, unknown>) => void) => void; set: (data: Record<string, unknown>) => void } } } }).chrome;
    if (gChrome?.storage?.local) {
      gChrome.storage.local.get(['autoPlayOverview'], (res) => {
        if (typeof res?.autoPlayOverview === 'boolean') {
          autoPlayCheck.checked = res.autoPlayOverview;
        }
      });
    }
  }

  // Dynamic slider indicators
  volumeSlider?.addEventListener('input', () => {
    if (volumeVal && volumeSlider) {
      volumeVal.textContent = `${Math.round(Number(volumeSlider.value) * 100)}%`;
    }
  });

  speedSlider?.addEventListener('input', () => {
    if (speedVal && speedSlider) {
      speedVal.textContent = `${Number(speedSlider.value).toFixed(2)}x`;
    }
  });

  calibrateBtn?.addEventListener('click', () => {
    void instance.playCalibrationTone();
  });

  function applySettings(): void {
    const volume = volumeSlider ? Number(volumeSlider.value) : currentPrefs.audio.volume;
    const speed = speedSlider ? Number(speedSlider.value) : currentPrefs.audio.speed;
    const scale = (scaleSelect?.value ?? currentPrefs.audio.scale) as ScaleType;
    const multiSeriesMode = (multiSeriesSelect?.value ?? currentPrefs.audio.multiSeriesMode ?? 'solo') as MultiSeriesMode;
    const mode = (speechModeSelect?.value ?? currentPrefs.speech.mode) as SpeechMode;
    const verbosity = (verbositySelect?.value ?? currentPrefs.speech.verbosity) as Verbosity;
    const drone = droneCheck?.checked ?? currentPrefs.audio.referenceDrone;
    const monoSafe = monoSafeCheck?.checked ?? currentPrefs.audio.monoSafe;
    const calmMode = calmCheck?.checked ?? currentPrefs.audio.calmMode;

    if (autoPlayCheck) {
      const isAuto = autoPlayCheck.checked;
      try {
        localStorage.setItem('auragraph.autoPlayOverview', String(isAuto));
        const gChrome = (globalThis as unknown as { chrome?: { storage?: { local?: { set: (data: Record<string, unknown>) => void } } } }).chrome;
        if (gChrome?.storage?.local) {
          gChrome.storage.local.set({ autoPlayOverview: isAuto });
        }
      } catch {}
    }

    instance.updatePreferences({
      audio: {
        volume,
        speed,
        scale,
        referenceDrone: drone,
        monoSafe,
        calmMode,
        multiSeriesMode,
      },
      speech: {
        mode,
        verbosity,
      },
    });

    closeDialog();
  }

  function closeDialog(): void {
    document.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    returnFocusEl?.focus();
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeDialog();
      return;
    }

    if (e.key === 'Tab') {
      const focusable = backdrop.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey) {
        if (
          document.activeElement === first ||
          (container.contains(document.activeElement as Node) &&
            (container as ShadowRoot).activeElement === first)
        ) {
          last?.focus();
          e.preventDefault();
        }
      } else {
        if (
          document.activeElement === last ||
          (container.contains(document.activeElement as Node) &&
            (container as ShadowRoot).activeElement === last)
        ) {
          first?.focus();
          e.preventDefault();
        }
      }
    }
  }

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      closeDialog();
    }
  });

  closeBtn?.addEventListener('click', closeDialog);
  saveBtn?.addEventListener('click', applySettings);
  document.addEventListener('keydown', onKeyDown);

  // Set initial focus
  closeBtn?.focus();
}
