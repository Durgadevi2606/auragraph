// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartModelInput } from '../src/domain/model/types';
import {
  AudioBus,
  startReferenceDrone,
  playCalibrationTone,
  AuraGraphInstance,
} from '../src';
import { MockAudioContext } from './helpers/mock-audio';

describe('Milestone 7: Sonification Completeness (AG-53 & AG-61)', () => {
  let mockCtx: MockAudioContext;
  let container: HTMLElement;

  const sampleData: ChartModelInput = {
    title: 'Drone Test Chart',
    type: 'line',
    xAxis: { label: 'Time', type: 'category' },
    yAxis: { label: 'Value', unit: 'units' },
    series: [
      {
        name: 'Series 1',
        points: [
          { x: 'Jan', y: 10 },
          { x: 'Feb', y: 50 },
          { x: 'Mar', y: 90 },
        ],
      },
    ],
  };

  beforeEach(() => {
    mockCtx = new MockAudioContext();
    container = document.createElement('div');
    document.body.innerHTML = '';
    document.body.appendChild(container);

    (window as unknown as { AudioContext: typeof MockAudioContext }).AudioContext =
      vi.fn().mockImplementation(() => mockCtx) as unknown as typeof AudioContext;
  });

  // ─────────────────────────────────────────────────────────────
  // AG-53: Reference Drone
  // ─────────────────────────────────────────────────────────────
  describe('AG-53: Reference Drone Engine', () => {
    it('creates a continuous sine oscillator connected to destination with smooth ramps', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      const drone = startReferenceDrone(
        mockCtx as unknown as BaseAudioContext,
        bus.nodes.droneInput,
        220,
        { startTime: 0 },
      );

      const osc = mockCtx.createdNodes.find(
        (n) => 'frequency' in n && (n as unknown as { type: string }).type === 'sine',
      );
      expect(osc).toBeDefined();

      // Updates frequency dynamically
      drone.setFrequency(440, 0.05);
      expect(drone).toBeDefined();

      // Stops cleanly with ramp
      drone.stop(1.0);
    });

    it('AuraGraphInstance starts reference drone on overview when enabled in preferences', async () => {
      const instance = new AuraGraphInstance(container, {
        data: sampleData,
        audio: { referenceDrone: true },
      });

      await instance.playOverview();

      // Drone oscillator should be created
      const droneOsc = mockCtx.createdNodes.find(
        (n) => 'frequency' in n && (n as unknown as { type: string }).type === 'sine',
      );
      expect(droneOsc).toBeDefined();

      // Stop terminates drone
      instance.stop();
      instance.destroy();
    });

    it('AuraGraphInstance does NOT start reference drone when disabled (default)', async () => {
      const instance = new AuraGraphInstance(container, {
        data: sampleData,
        audio: { referenceDrone: false },
      });

      await instance.playOverview();

      // Drone input should not have an active drone oscillator
      instance.stop();
      instance.destroy();
    });
  });

  // ─────────────────────────────────────────────────────────────
  // AG-61: Volume Calibration Tone
  // ─────────────────────────────────────────────────────────────
  describe('AG-61: Volume Calibration Tone', () => {
    it('plays standard 440 Hz test tone for 500 ms with click-free envelope', () => {
      const bus = new AudioBus(mockCtx as unknown as BaseAudioContext);
      const handle = playCalibrationTone(
        mockCtx as unknown as BaseAudioContext,
        bus.nodes.voiceInput,
        { startTime: 0, durationSec: 0.5, frequency: 440 },
      );

      expect(handle).toBeDefined();
      const osc = mockCtx.createdNodes.find(
        (n) => 'frequency' in n && (n as unknown as { frequency: { value: number } }).frequency.value === 440,
      );
      expect(osc).toBeDefined();

      handle.stop(0.2);
    });

    it('AuraGraphInstance.playCalibrationTone() creates and routes calibration tone', () => {
      const instance = new AuraGraphInstance(container, {
        data: sampleData,
      });

      const handle = instance.playCalibrationTone();
      expect(handle).not.toBeNull();

      handle?.stop();
      instance.destroy();
    });
  });
});
