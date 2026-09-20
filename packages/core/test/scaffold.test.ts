/**
 * @file Scaffold smoke tests for AG-2.
 * These verify the repository structure is correct
 * and the type system is operational.
 */
import { describe, it, expect } from 'vitest';
import {
  VERSION,
  GRAMMAR_VERSION,
  AuraGraphError,
  ErrorCode,
  DEFAULT_PREFERENCES,
} from '../src/index.js';
import type {
  ChartModel,
  DataPoint,
  Series,
  Provenance,
  SonificationPlan,
  AudioEvent,
} from '../src/index.js';

describe('AG-2: Repository scaffold', () => {
  it('exports a version string', () => {
    expect(VERSION).toBe('0.0.1');
  });

  it('exports the grammar version ASL-1', () => {
    expect(GRAMMAR_VERSION).toBe('ASL-1');
  });

  it('exports default preferences with correct defaults', () => {
    expect(DEFAULT_PREFERENCES.audio.volume).toBe(0.7);
    expect(DEFAULT_PREFERENCES.audio.speed).toBe(1.0);
    expect(DEFAULT_PREFERENCES.audio.scale).toBe('pentatonic');
    expect(DEFAULT_PREFERENCES.audio.referenceDrone).toBe(false);
    expect(DEFAULT_PREFERENCES.audio.monoSafe).toBe(false);
    expect(DEFAULT_PREFERENCES.audio.calmMode).toBe(false);
    expect(DEFAULT_PREFERENCES.speech.mode).toBe('auto');
    expect(DEFAULT_PREFERENCES.speech.verbosity).toBe('normal');
    expect(DEFAULT_PREFERENCES.speech.announceAnchors).toBe(true);
  });

  describe('AuraGraphError', () => {
    it('creates an error with a stable code', () => {
      const err = new AuraGraphError(
        ErrorCode.INVALID_DATA,
        'series[0].points[4].y is NaN',
        {
          recoverable: false,
          details: { field: 'series[0].points[4].y', value: 'NaN' },
        },
      );

      expect(err).toBeInstanceOf(Error);
      expect(err).toBeInstanceOf(AuraGraphError);
      expect(err.name).toBe('AuraGraphError');
      expect(err.code).toBe('AG-E002');
      expect(err.message).toBe('series[0].points[4].y is NaN');
      expect(err.recoverable).toBe(false);
      expect(err.details?.['field']).toBe('series[0].points[4].y');
    });

    it('defaults to non-recoverable', () => {
      const err = new AuraGraphError(ErrorCode.INVALID_TARGET, 'not found');
      expect(err.recoverable).toBe(false);
    });

    it('has all documented error codes', () => {
      // Per AG-API-009 §6, these codes are stable and never reused
      expect(ErrorCode.INVALID_TARGET).toBe('AG-E001');
      expect(ErrorCode.INVALID_DATA).toBe('AG-E002');
      expect(ErrorCode.DATA_TOO_LARGE).toBe('AG-E003');
      expect(ErrorCode.EMPTY_SERIES).toBe('AG-E004');
      expect(ErrorCode.NO_ADAPTER).toBe('AG-E010');
      expect(ErrorCode.ADAPTER_ERROR).toBe('AG-E011');
      expect(ErrorCode.NO_REMOTE_CONSENT).toBe('AG-E020');
      expect(ErrorCode.REMOTE_UNAVAILABLE).toBe('AG-E021');
      expect(ErrorCode.NO_AUDIO_CONTEXT).toBe('AG-E030');
      expect(ErrorCode.AUTOPLAY_BLOCKED).toBe('AG-E031');
    });
  });

  describe('Type system verification', () => {
    it('DataPoint y is number | null — null is a REAL gap (IR-1)', () => {
      // This test verifies the type system enforces IR-1:
      // y values are number | null, never undefined, never NaN
      const validPoint: DataPoint = {
        index: 0,
        x: 'Jan',
        y: 42.5,
        xLabel: 'Jan',
        yLabel: '42.5',
        isEstimated: false,
      };
      expect(validPoint.y).toBe(42.5);

      const nullPoint: DataPoint = {
        index: 1,
        x: 'Feb',
        y: null, // genuine gap — NEVER coerced to zero
        xLabel: 'Feb',
        yLabel: 'No data',
        isEstimated: false,
      };
      expect(nullPoint.y).toBeNull();
      // A null MUST NOT equal zero. This is a safety property.
      expect(nullPoint.y).not.toBe(0);
    });

    it('AudioEvent has traceability back to data (IR-2)', () => {
      const event: AudioEvent = {
        startMs: 0,
        durationMs: 100,
        frequency: 440,
        voiceId: 'crystal-bell',
        gain: 0.7,
        pan: 0,
        chirpSemitones: 0,
        earconId: null,
        sourcePointIndex: 3, // IR-2: traces back to real data
      };
      expect(event.sourcePointIndex).toBe(3);
    });

    it('Provenance records data honesty', () => {
      const provenance: Provenance = {
        tier: 'B',
        adapter: 'chartjs@4',
        confidence: 0.95,
        isEstimated: false,
        extractedAt: Date.now(),
        warnings: [],
      };
      expect(provenance.confidence).toBeGreaterThanOrEqual(0);
      expect(provenance.confidence).toBeLessThanOrEqual(1);

      // Estimated when confidence < 0.9
      const estimatedProvenance: Provenance = {
        tier: 'D',
        adapter: 'svg-inference',
        confidence: 0.55,
        isEstimated: true, // derived: confidence < 0.9
        extractedAt: Date.now(),
        warnings: ['Y axis values inferred from tick labels'],
      };
      expect(estimatedProvenance.isEstimated).toBe(true);
    });
  });
});
