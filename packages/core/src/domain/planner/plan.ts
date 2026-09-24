/**
 * @module domain/planner/plan
 * SonificationPlan builder per AG-SDS-003 §4 and AG-DFD-006 §4.
 * PURE — no Web Audio objects. Deterministic given inputs.
 */

import type {
  Analysis,
  AudioEvent,
  ChartModel,
  DataPoint,
  Landmark,
  Preferences,
  Series,
  SeriesStats,
  SonificationPlan,
  SpeechEvent,
  Tier,
  MultiSeriesMode,
} from '../model/types';
import { DEFAULT_PREFERENCES } from '../model/types';
import { analyzeModel } from '../analysis/analyze';
import { computeStats } from '../analysis/stats';
import { detectLandmarks } from '../analysis/landmarks';
import { analyzeShape } from '../analysis/shape';
import { lttb } from '../analysis/lttb';
import {
  calculateOverviewTiming,
  computeSlopeChirp,
  getVoiceRegister,
  indexToPan,
  midiToFrequency,
  valueToMidi,
} from '../mapping';
import { formatDetailedPoint, formatLandmarkTag, formatPointAnnouncement, formatPreamble, formatShapeDigest } from '../formatter/announce';

export interface PlanOptions {
  /** Active point index for Tier 3 (defaults to 0) */
  readonly pointIndex?: number;
  /** Active series index for solo playback (defaults to 0) */
  readonly seriesIndex?: number;
  /** Multi-series mode override ('solo' | 'interleaved' | 'concurrent') */
  readonly multiSeriesMode?: MultiSeriesMode;
  /** Precomputed analysis (if omitted, computed on the fly) */
  readonly analysis?: Analysis;
  /** Whether right-to-left layout is active (AG-SDS-003 §9) */
  readonly isRtl?: boolean;
}

/**
 * Builds a deterministic, pure SonificationPlan for a given ChartModel and exploration Tier.
 *
 * Invariants (AG-QA-012 §3.2):
 * - Determinism: Same (model, tier, prefs) ⟹ byte-identical plan
 * - Monotonic scheduling: events[i].startMs <= events[i+1].startMs
 * - Plan traceability: Every event with a sourcePointIndex maps to a real data point (IR-2)
 * - Duration bounds: 2.8s <= totalDurationMs * speed <= 12s for Tier 1
 */
export function buildPlan(
  model: ChartModel,
  tier: Tier,
  prefs: Preferences = DEFAULT_PREFERENCES,
  options?: PlanOptions,
): SonificationPlan {
  const seriesIdx = options?.seriesIndex ?? 0;
  const series = model.series[seriesIdx] ?? model.series[0];

  // If chart has no series or no points
  if (!series || series.points.length === 0) {
    return {
      planId: `plan_${tier}_empty`,
      tier,
      totalDurationMs: 0,
      events: [],
      speech: [],
    };
  }

  // Precomputed or freshly analyzed stats & landmarks
  let stats: SeriesStats;
  let landmarks: readonly Landmark[];

  if (options?.analysis) {
    stats = options.analysis.stats.get(series.id) ?? computeStats(series);
    landmarks = options.analysis.landmarks.filter((l) => l.seriesId === series.id);
  } else {
    stats = computeStats(series);
    landmarks = detectLandmarks(series, stats);
  }

  const landmarkMap = new Map<number, Landmark>();
  for (const lm of landmarks) {
    landmarkMap.set(lm.pointIndex, lm);
  }

  const isRtl = options?.isRtl ?? false;
  const planId = `plan_t${tier}_s${seriesIdx}_${model.title.replace(/[^a-zA-Z0-9]/g, '_')}`;

  switch (tier) {
    case 0:
      return buildTier0Plan(planId, model, prefs);
    case 1:
      return buildTier1Plan(planId, model, prefs, isRtl, options);
    case 2:
      return buildTier2Plan(planId, series, landmarks, stats, prefs, isRtl);
    case 3:
      return buildTier3Plan(
        planId,
        series,
        stats,
        landmarkMap,
        prefs,
        options?.pointIndex ?? 0,
        isRtl,
      );
    case 4:
      return buildTier4Plan(planId, model, prefs, isRtl);
  }
}

/**
 * Tier 0 — Context Preamble (AG-SDS-003 §4.1)
 */
function buildTier0Plan(planId: string, model: ChartModel, prefs: Preferences): SonificationPlan {
  const text = formatPreamble(model, { verbosity: prefs.speech.verbosity });

  return {
    planId,
    tier: 0,
    totalDurationMs: 0,
    events: [],
    speech: [
      {
        startMs: 0,
        text,
        priority: 'polite',
      },
    ],
  };
}

/**
 * Tier 1 — Overview / Gist (AG-SDS-003 §4.2, AG-54, AG-64)
 * Supports solo, interleaved, and concurrent multi-series playback + calm mode.
 */
function buildTier1Plan(
  planId: string,
  model: ChartModel,
  prefs: Preferences,
  isRtl: boolean,
  options?: PlanOptions,
): SonificationPlan {
  const mode: MultiSeriesMode =
    options?.multiSeriesMode ?? prefs.audio.multiSeriesMode ?? 'solo';
  const isCalm = prefs.audio.calmMode === true;
  const analysis = options?.analysis ?? analyzeModel(model);

  const speech: SpeechEvent[] = [];

  // Determine series to play
  let targetSeries: Series[] = [];
  if (mode === 'solo' || model.series.length <= 1) {
    const sIdx = options?.seriesIndex ?? 0;
    const s = model.series[sIdx] ?? model.series[0];
    if (s) targetSeries.push(s);
  } else {
    // Multi-series (interleaved or concurrent)
    const visible = model.series.filter((s) => s.visible !== false);
    if (visible.length <= 1) {
      targetSeries = visible.length === 1 ? [visible[0]!] : [model.series[0]!];
    } else if (visible.length > 3) {
      speech.push({
        startMs: 0,
        text: `Maximum 3 series supported for ${mode} playback. Playing first 3 series only.`,
        priority: 'polite',
      });
      targetSeries = visible.slice(0, 3);
    } else {
      targetSeries = visible;
    }
  }

  if (targetSeries.length === 0) {
    return {
      planId,
      tier: 1,
      totalDurationMs: 0,
      events: [],
      speech: [],
    };
  }

  const events: AudioEvent[] = [];

  if (mode === 'concurrent' && targetSeries.length > 1) {
    // ── Concurrent Mode (AG-54) ──
    const maxN = Math.max(...targetSeries.map((s) => s.points.length));
    const baseTiming = calculateOverviewTiming(maxN, prefs.audio.speed);
    const slotMs = isCalm ? Math.round(baseTiming.slotMs * 1.5) : baseTiming.slotMs;
    const totalDurationMs = maxN * slotMs;
    const energyGain = 1 / Math.sqrt(targetSeries.length);

    for (let p = 0; p < maxN; p++) {
      const startMs = p * slotMs;
      const pan = indexToPan(p, maxN, { isRtl, monoSafe: prefs.audio.monoSafe });

      for (const s of targetSeries) {
        const pt = s.points[p];
        if (!pt) continue;

        const sStats = analysis.stats.get(s.id) ?? computeStats(s);
        const voiceReg = getVoiceRegister(s.voiceId, true); // Concurrent register bias
        const sLandmarks = analysis.landmarks.filter((l) => l.seriesId === s.id);
        const lm = sLandmarks.find((l) => l.pointIndex === pt.index);

        let earconId = lm ? lm.earconId : null;
        if (isCalm && earconId && lm?.type !== 'global-max' && lm?.type !== 'global-min') {
          earconId = null; // Calm mode omits non-global earcons (AG-64)
        }

        if (pt.y === null) {
          events.push({
            startMs,
            durationMs: slotMs,
            frequency: null,
            voiceId: s.voiceId,
            gain: 0.1 * energyGain,
            pan,
            chirpSemitones: 0,
            earconId: 'noise-hiss',
            sourcePointIndex: pt.index,
          });
        } else {
          const midi = valueToMidi(pt.y, sStats.min, sStats.max, {
            scaleType: prefs.audio.scale,
            scaleMode: s.scale,
            minMidi: voiceReg.minMidi,
            maxMidi: voiceReg.maxMidi,
          });
          const frequency = midiToFrequency(midi);
          const yRange = sStats.max - sStats.min;
          const prevY = p > 0 ? (s.points[p - 1]?.y ?? null) : null;
          const chirp = isCalm ? { semitones: 0 } : computeSlopeChirp(pt.y, prevY, yRange);

          events.push({
            startMs,
            durationMs: slotMs,
            frequency,
            voiceId: s.voiceId,
            gain: energyGain,
            pan,
            chirpSemitones: chirp.semitones,
            earconId,
            sourcePointIndex: pt.index,
          });
        }
      }
    }

    return {
      planId,
      tier: 1,
      totalDurationMs,
      events,
      speech,
    };
  } else if (mode === 'interleaved' && targetSeries.length > 1) {
    // ── Interleaved Mode (AG-54) ──
    const maxN = Math.max(...targetSeries.map((s) => s.points.length));
    const totalSlots = maxN * targetSeries.length;
    const baseTiming = calculateOverviewTiming(totalSlots, prefs.audio.speed);
    const slotMs = isCalm ? Math.round(baseTiming.slotMs * 1.5) : baseTiming.slotMs;
    const totalDurationMs = totalSlots * slotMs;

    let slotCounter = 0;
    for (let p = 0; p < maxN; p++) {
      const pan = indexToPan(p, maxN, { isRtl, monoSafe: prefs.audio.monoSafe });

      for (const s of targetSeries) {
        const pt = s.points[p];
        const startMs = slotCounter * slotMs;
        slotCounter++;

        if (!pt) continue;

        const sStats = analysis.stats.get(s.id) ?? computeStats(s);
        const voiceReg = getVoiceRegister(s.voiceId, false);
        const sLandmarks = analysis.landmarks.filter((l) => l.seriesId === s.id);
        const lm = sLandmarks.find((l) => l.pointIndex === pt.index);

        let earconId = lm ? lm.earconId : null;
        // In Tier 1 Sound Overview, keep only global-max, global-min, and null gaps.
        // Intermediate landmarks do not play distracting percussion so the pitch curve is pure.
        if (lm?.type !== 'global-max' && lm?.type !== 'global-min') {
          earconId = null;
        }

        if (pt.y === null) {
          events.push({
            startMs,
            durationMs: slotMs,
            frequency: null,
            voiceId: s.voiceId,
            gain: 0.1,
            pan,
            chirpSemitones: 0,
            earconId: 'noise-hiss',
            sourcePointIndex: pt.index,
          });
        } else {
          const midi = valueToMidi(pt.y, sStats.min, sStats.max, {
            scaleType: prefs.audio.scale,
            scaleMode: s.scale,
            minMidi: voiceReg.minMidi,
            maxMidi: voiceReg.maxMidi,
          });
          const frequency = midiToFrequency(midi);
          const yRange = sStats.max - sStats.min;
          const prevY = p > 0 ? (s.points[p - 1]?.y ?? null) : null;
          const chirp = isCalm ? { semitones: 0 } : computeSlopeChirp(pt.y, prevY, yRange);

          events.push({
            startMs,
            durationMs: slotMs,
            frequency,
            voiceId: s.voiceId,
            gain: 1.0,
            pan,
            chirpSemitones: chirp.semitones,
            earconId,
            sourcePointIndex: pt.index,
          });
        }
      }
    }

    return {
      planId,
      tier: 1,
      totalDurationMs,
      events,
      speech,
    };
  } else {
    // ── Solo Mode ──
    const series = targetSeries[0]!;
    const sStats = analysis.stats.get(series.id) ?? computeStats(series);
    const sLandmarks = analysis.landmarks.filter((l) => l.seriesId === series.id);
    const landmarkMap = new Map<number, Landmark>();
    for (const lm of sLandmarks) {
      landmarkMap.set(lm.pointIndex, lm);
    }

    const n = series.points.length;
    const timing = calculateOverviewTiming(n, prefs.audio.speed);
    let slotMs = timing.slotMs;
    if (isCalm) {
      slotMs = Math.round(slotMs * 1.5);
    }

    const maxSlots = Math.floor(12000 / slotMs);
    const landmarkIndices = new Set(sLandmarks.map((l) => l.pointIndex));

    let pointsToPlay: readonly DataPoint[] = series.points;
    if (n > maxSlots) {
      pointsToPlay = lttb(series.points, maxSlots, landmarkIndices);
    }

    const voiceReg = getVoiceRegister(series.voiceId, false);
    const yRange = sStats.max - sStats.min;
    let prevY: number | null = null;

    for (let i = 0; i < pointsToPlay.length; i++) {
      const pt = pointsToPlay[i]!;
      const startMs = i * slotMs;
      const pan = indexToPan(pt.index, n, { isRtl, monoSafe: prefs.audio.monoSafe });

      if (pt.y === null) {
        events.push({
          startMs,
          durationMs: slotMs,
          frequency: null,
          voiceId: series.voiceId,
          gain: 0.1,
          pan,
          chirpSemitones: 0,
          earconId: 'noise-hiss',
          sourcePointIndex: pt.index,
        });
        prevY = null;
      } else {
        const midi = valueToMidi(pt.y, sStats.min, sStats.max, {
          scaleType: prefs.audio.scale,
          scaleMode: series.scale,
          minMidi: voiceReg.minMidi,
          maxMidi: voiceReg.maxMidi,
        });
        const frequency = midiToFrequency(midi);
        const chirp = isCalm ? { semitones: 0 } : computeSlopeChirp(pt.y, prevY, yRange);
        const landmark = landmarkMap.get(pt.index);

        let earconId = landmark ? landmark.earconId : null;
        // In Tier 1 Sound Overview, keep only global-max, global-min, and null gaps.
        // Intermediate landmarks do not play distracting percussion so the pitch curve is pure.
        if (landmark?.type !== 'global-max' && landmark?.type !== 'global-min') {
          earconId = null;
        }

        events.push({
          startMs,
          durationMs: slotMs,
          frequency,
          voiceId: series.voiceId,
          gain: 1.0,
          pan,
          chirpSemitones: chirp.semitones,
          earconId,
          sourcePointIndex: pt.index,
        });

        prevY = pt.y;
      }
    }

    if (prefs.speech.announceAnchors && pointsToPlay.length >= 4) {
      const q1Idx = Math.floor(pointsToPlay.length * 0.25);
      const q2Idx = Math.floor(pointsToPlay.length * 0.5);
      const q3Idx = Math.floor(pointsToPlay.length * 0.75);

      speech.push({ startMs: q1Idx * slotMs, text: 'quarter', priority: 'polite' });
      speech.push({ startMs: q2Idx * slotMs, text: 'halfway', priority: 'polite' });
      speech.push({ startMs: q3Idx * slotMs, text: 'three-quarters', priority: 'polite' });
    }

    return {
      planId,
      tier: 1,
      totalDurationMs: pointsToPlay.length * slotMs,
      events,
      speech,
    };
  }
}

/**
 * Tier 2 — Shape & Landmark Digest (AG-SDS-003 §4.3)
 * Plays earcon markers and voice tags at each detected landmark.
 */
function buildTier2Plan(
  planId: string,
  series: Series,
  landmarks: readonly Landmark[],
  stats: SeriesStats,
  prefs: Preferences,
  isRtl: boolean,
): SonificationPlan {
  const events: AudioEvent[] = [];
  const speech: SpeechEvent[] = [];
  const slotDuration = 600; // 600ms per landmark in digest
  const totalPoints = series.points.length;
  const voiceReg = getVoiceRegister(series.voiceId, false);

  for (let i = 0; i < landmarks.length; i++) {
    const lm = landmarks[i]!;
    const pt = series.points[lm.pointIndex];
    if (!pt) continue;

    const startMs = i * slotDuration;
    const pan = indexToPan(pt.index, totalPoints, {
      isRtl,
      monoSafe: prefs.audio.monoSafe,
    });

    const frequency =
      pt.y !== null
        ? midiToFrequency(
            valueToMidi(pt.y, stats.min, stats.max, {
              scaleType: prefs.audio.scale,
              minMidi: voiceReg.minMidi,
              maxMidi: voiceReg.maxMidi,
            }),
          )
        : null;

    events.push({
      startMs,
      durationMs: 400,
      frequency,
      voiceId: series.voiceId,
      gain: 1.0,
      pan,
      chirpSemitones: 0,
      earconId: lm.earconId,
      sourcePointIndex: pt.index,
    });

    const speechText = formatLandmarkTag(lm, pt, series.unit);
    speech.push({
      startMs,
      text: speechText,
      priority: 'polite',
    });
  }

  const totalDurationMs = Math.max(1000, landmarks.length * slotDuration);

  return {
    planId,
    tier: 2,
    totalDurationMs,
    events,
    speech,
  };
}

/**
 * Tier 3 — Detailed Coordinate Inspector (AG-SDS-003 §4.4)
 * Provides rich voice narration with X/Y coordinates, % change from previous,
 * landmark context, and position within the dataset.
 */
function buildTier3Plan(
  planId: string,
  series: Series,
  stats: SeriesStats,
  landmarkMap: ReadonlyMap<number, Landmark>,
  prefs: Preferences,
  pointIndex: number,
  isRtl: boolean,
): SonificationPlan {
  const n = series.points.length;
  const clampedIdx = Math.max(0, Math.min(n - 1, pointIndex));
  const pt = series.points[clampedIdx]!;

  const pan = indexToPan(pt.index, n, {
    isRtl,
    monoSafe: prefs.audio.monoSafe,
  });

  const prevPt = clampedIdx > 0 ? series.points[clampedIdx - 1] : null;
  const prevY = prevPt ? prevPt.y : null;
  const yRange = stats.max - stats.min;

  const landmark = landmarkMap.get(pt.index) ?? null;
  const voiceReg = getVoiceRegister(series.voiceId, false);

  let frequency: number | null = null;
  let earconId = landmark ? landmark.earconId : null;
  let gain = 1.0;
  let chirp = 0;

  if (pt.y === null) {
    earconId = 'noise-hiss';
    gain = 0.1;
  } else {
    const midi = valueToMidi(pt.y, stats.min, stats.max, {
      scaleType: prefs.audio.scale,
      scaleMode: series.scale,
      minMidi: voiceReg.minMidi,
      maxMidi: voiceReg.maxMidi,
    });
    frequency = midiToFrequency(midi);
    chirp = computeSlopeChirp(pt.y, prevY, yRange).semitones;
  }

  const event: AudioEvent = {
    startMs: 0,
    durationMs: 250,
    frequency,
    voiceId: series.voiceId,
    gain,
    pan,
    chirpSemitones: chirp,
    earconId,
    sourcePointIndex: pt.index,
  };

  // Use the rich detailed point formatter for Tier 3
  const isStandalone = prefs.speech.mode === 'standalone';
  const speechOffset = isStandalone ? 250 : 0;

  const speechText =
    prefs.speech.verbosity === 'verbose'
      ? formatDetailedPoint(pt, {
          seriesName: series.name,
          unit: series.unit ?? null,
          landmark,
          totalPoints: n,
          pointIndex: pt.index,
          previousPoint: prevPt ?? null,
          stats,
        })
      : formatPointAnnouncement(pt, {
          seriesName: series.name,
          unit: series.unit,
          landmark,
          totalPoints: n,
          pointIndex: pt.index,
          verbosity: prefs.speech.verbosity,
        });

  const speech: SpeechEvent[] = [
    {
      startMs: speechOffset,
      text: speechText,
      priority: 'polite',
    },
  ];

  return {
    planId,
    tier: 3,
    totalDurationMs: 500,
    events: [event],
    speech,
  };
}

/**
 * Tier 4 — Compare (AG-SDS-003 §4.5)
 */
function buildTier4Plan(
  planId: string,
  model: ChartModel,
  prefs: Preferences,
  isRtl: boolean,
): SonificationPlan {
  const sA = model.series[0];
  const sB = model.series[1];

  if (!sA || !sB) {
    return {
      planId,
      tier: 4,
      totalDurationMs: 0,
      events: [],
      speech: [],
    };
  }

  const n = Math.min(sA.points.length, sB.points.length);
  const timing = calculateOverviewTiming(n, prefs.audio.speed);
  const slotMs = timing.slotMs;

  const statsA = computeStats(sA);
  const statsB = computeStats(sB);
  const globalMin = Math.min(statsA.min, statsB.min);
  const globalMax = Math.max(statsA.max, statsB.max);

  const events: AudioEvent[] = [];

  // Alternating mode: A then B per x-slot (Bregman stream segregation)
  const halfSlot = Math.round(slotMs / 2);

  for (let i = 0; i < n; i++) {
    const ptA = sA.points[i]!;
    const ptB = sB.points[i]!;
    const pan = indexToPan(i, n, { isRtl, monoSafe: prefs.audio.monoSafe });

    // Voice A
    if (ptA.y !== null) {
      const midiA = valueToMidi(ptA.y, globalMin, globalMax, {
        scaleType: prefs.audio.scale,
      });
      events.push({
        startMs: i * slotMs,
        durationMs: halfSlot,
        frequency: midiToFrequency(midiA),
        voiceId: sA.voiceId,
        gain: 0.8,
        pan,
        chirpSemitones: 0,
        earconId: null,
        sourcePointIndex: ptA.index,
      });
    }

    // Voice B
    if (ptB.y !== null) {
      const midiB = valueToMidi(ptB.y, globalMin, globalMax, {
        scaleType: prefs.audio.scale,
      });
      events.push({
        startMs: i * slotMs + halfSlot,
        durationMs: halfSlot,
        frequency: midiToFrequency(midiB),
        voiceId: sB.voiceId,
        gain: 0.8,
        pan,
        chirpSemitones: 0,
        earconId: null,
        sourcePointIndex: ptB.index,
      });
    }
  }

  return {
    planId,
    tier: 4,
    totalDurationMs: timing.totalDurationMs,
    events,
    speech: [],
  };
}
