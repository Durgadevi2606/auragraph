import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AuraGraph } from '@auragraph/core';
import { mountControlBar, showHelpDialog, showSettingsDialog } from '../src/index.js';

describe('@auragraph/ui — Accessible Control Bar & Dialogs', () => {
  let chartContainer: HTMLDivElement;
  let inst: ReturnType<typeof AuraGraph.attach>;

  beforeEach(() => {
    chartContainer = document.createElement('div');
    chartContainer.id = 'test-chart';
    document.body.appendChild(chartContainer);

    inst = AuraGraph.attach(chartContainer, {
      data: {
        title: 'Monthly Test Metric',
        series: [
          {
            name: 'Cases',
            points: [
              { x: 'Jan', y: 100 },
              { x: 'Feb', y: 250 },
              { x: 'Mar', y: null },
              { x: 'Apr', y: 400 },
            ],
          },
          {
            name: 'Recoveries',
            points: [
              { x: 'Jan', y: 80 },
              { x: 'Feb', y: 200 },
              { x: 'Mar', y: 220 },
              { x: 'Apr', y: 350 },
            ],
          },
        ],
      },
    });
  });

  afterEach(() => {
    inst.detach();
    chartContainer.remove();
  });

  it('mounts Shadow DOM control bar with isolated root and accessible buttons', () => {
    const handle = mountControlBar(inst);
    expect(handle.host).toBeTruthy();
    expect(handle.shadowRoot).toBeTruthy();

    const playBtn = handle.shadowRoot.querySelector('.ag-btn-play');
    const stopBtn = handle.shadowRoot.querySelector('.ag-btn-stop');
    const digestBtn = handle.shadowRoot.querySelector('.ag-btn-digest');
    const detailsBtn = handle.shadowRoot.querySelector('.ag-btn-details');
    const marksBtn = handle.shadowRoot.querySelector('.ag-btn-marks');
    const tableBtn = handle.shadowRoot.querySelector('.ag-btn-table');
    const speedSlider = handle.shadowRoot.querySelector('.ag-speed-slider');

    expect(playBtn).toBeTruthy();
    expect(stopBtn).toBeTruthy();
    expect(digestBtn).toBeTruthy();
    expect(detailsBtn).toBeTruthy();
    expect(marksBtn).toBeTruthy();
    expect(tableBtn).toBeTruthy();
    expect(speedSlider).toBeTruthy();

    handle.unmount();
  });

  it('triggers instance actions on button clicks', () => {
    const playSpy = vi.spyOn(inst, 'playOverview').mockImplementation(async () => {});
    const stopSpy = vi.spyOn(inst, 'stop').mockImplementation(() => {});
    const digestSpy = vi.spyOn(inst, 'playDigest').mockImplementation(async () => {});

    const handle = mountControlBar(inst);
    const playBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('.ag-btn-play')!;
    const stopBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('.ag-btn-stop')!;
    const marksBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('.ag-btn-marks')!;

    playBtn.click();
    expect(playSpy).toHaveBeenCalled();

    stopBtn.click();
    expect(stopSpy).toHaveBeenCalled();

    marksBtn.click();
    expect(digestSpy).toHaveBeenCalled();

    handle.unmount();
  });

  it('toggles accessible data table visibility', () => {
    const handle = mountControlBar(inst);
    const tableBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('.ag-btn-table')!;
    const table = inst.getTable();

    // Initially hidden
    expect(table.hasAttribute('hidden')).toBe(true);

    tableBtn.click();
    expect(table.hasAttribute('hidden')).toBe(false);
    expect(table.style.display).toBe('table');

    tableBtn.click();
    expect(table.hasAttribute('hidden')).toBe(true);

    handle.unmount();
  });

  it('adjusts playback speed via slider and updates instance preferences', () => {
    const handle = mountControlBar(inst);
    const speedSlider = handle.shadowRoot.querySelector<HTMLInputElement>('.ag-speed-slider')!;
    const speedBadge = handle.shadowRoot.querySelector<HTMLElement>('.ag-speed-badge')!;

    speedSlider.value = '2.25';
    speedSlider.dispatchEvent(new Event('input'));

    expect(speedBadge.textContent).toBe('2.25x');
    expect(inst.preferences.audio.speed).toBe(2.25);

    handle.unmount();
  });

  it('solos series via series pill buttons', () => {
    const soloSpy = vi.spyOn(inst, 'soloSeries');
    const handle = mountControlBar(inst);
    const pills = handle.shadowRoot.querySelectorAll<HTMLButtonElement>('.ag-series-pill');

    expect(pills.length).toBe(3); // All, Series 1, Series 2

    // Click Series 1 (data-series="0")
    pills[1].click();
    expect(soloSpy).toHaveBeenCalledWith(0);

    // Click All (data-series="-1")
    pills[0].click();
    expect(soloSpy).toHaveBeenCalledWith(null);

    handle.unmount();
  });

  it('updates live announcement mirror when a data point is focused', () => {
    const handle = mountControlBar(inst);
    const mirrorText = handle.shadowRoot.querySelector<HTMLElement>('.ag-mirror-text')!;

    inst.focusPoint(0, 1); // Feb: 250

    expect(mirrorText.textContent).toContain('Feb');
    expect(mirrorText.textContent).toContain('250');

    handle.unmount();
  });

  it('opens and closes keyboard shortcuts help dialog', () => {
    const handle = mountControlBar(inst);
    const helpBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('.ag-btn-help')!;

    helpBtn.click();

    const dialog = handle.shadowRoot.querySelector('.ag-dialog');
    expect(dialog).toBeTruthy();
    expect(dialog?.getAttribute('role')).toBe('dialog');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');

    // Close via close button
    const closeBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('.ag-close-btn')!;
    closeBtn.click();

    expect(handle.shadowRoot.querySelector('.ag-dialog')).toBeNull();

    handle.unmount();
  });

  it('opens settings dialog, alters settings, and updates preferences', () => {
    const handle = mountControlBar(inst);
    const settingsBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('.ag-btn-settings')!;

    settingsBtn.click();

    const dialog = handle.shadowRoot.querySelector('.ag-dialog');
    expect(dialog).toBeTruthy();

    const scaleSelect = handle.shadowRoot.querySelector<HTMLSelectElement>('#ag-opt-scale')!;
    const droneCheck = handle.shadowRoot.querySelector<HTMLInputElement>('#ag-opt-drone')!;
    const saveBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('.ag-save-btn')!;

    scaleSelect.value = 'diatonic';
    droneCheck.checked = true;

    saveBtn.click();

    expect(inst.preferences.audio.scale).toBe('diatonic');
    expect(inst.preferences.audio.referenceDrone).toBe(true);
    expect(handle.shadowRoot.querySelector('.ag-dialog')).toBeNull();

    handle.unmount();
  });

  it('closes dialogs when Escape key is pressed', () => {
    const handle = mountControlBar(inst);
    showHelpDialog(handle.shadowRoot);
    expect(handle.shadowRoot.querySelector('.ag-dialog')).toBeTruthy();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(handle.shadowRoot.querySelector('.ag-dialog')).toBeNull();

    handle.unmount();
  });

  it('triggers previous and next point navigation from visible toolbar buttons (AG-60, FR-NAV-10)', () => {
    const prevSpy = vi.spyOn(inst, 'previous');
    const nextSpy = vi.spyOn(inst, 'next');

    const handle = mountControlBar(inst);
    const prevBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('.ag-btn-prev')!;
    const nextBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('.ag-btn-next')!;

    expect(prevBtn).toBeTruthy();
    expect(nextBtn).toBeTruthy();

    prevBtn.click();
    expect(prevSpy).toHaveBeenCalledTimes(1);

    nextBtn.click();
    expect(nextSpy).toHaveBeenCalledTimes(1);

    handle.unmount();
  });

  it('triggers volume calibration tone and updates multi-series mode from settings dialog (AG-57, AG-61)', () => {
    const calibSpy = vi.spyOn(inst, 'playCalibrationTone').mockResolvedValue(undefined as never);
    const handle = mountControlBar(inst);
    showSettingsDialog(handle.shadowRoot, inst);

    const calibBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('#ag-btn-calibrate')!;
    const multiSeriesSelect = handle.shadowRoot.querySelector<HTMLSelectElement>('#ag-opt-multiseries')!;
    const saveBtn = handle.shadowRoot.querySelector<HTMLButtonElement>('.ag-save-btn')!;

    expect(calibBtn).toBeTruthy();
    expect(multiSeriesSelect).toBeTruthy();

    calibBtn.click();
    expect(calibSpy).toHaveBeenCalledTimes(1);

    multiSeriesSelect.value = 'concurrent';
    saveBtn.click();

    expect(inst.preferences.audio.multiSeriesMode).toBe('concurrent');

    handle.unmount();
  });
});
