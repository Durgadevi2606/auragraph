/**
 * @module domain/analysis/analyze
 * Comprehensive ChartModel analysis coordinator per AG-DFD-006 §4.
 * Computes series statistics and detected landmarks.
 * Pure functions — zero browser dependencies.
 */

import type { Analysis, ChartModel, Landmark, SeriesStats } from '../model/types';
import { detectLandmarks } from './landmarks';
import { computeStats } from './stats';

/**
 * Analyzes a validated ChartModel to extract landmarks and series statistics.
 *
 * @param model Validated ChartModel
 * @returns Analysis object with landmarks array and stats map
 */
export function analyzeModel(model: ChartModel): Analysis {
  const statsMap = new Map<string, SeriesStats>();
  const allLandmarks: Landmark[] = [];

  for (const s of model.series) {
    const stats = computeStats(s);
    statsMap.set(s.id, stats);

    const landmarks = detectLandmarks(s, stats);
    for (const lm of landmarks) {
      allLandmarks.push(lm);
    }
  }

  // Sort overall landmarks by series and pointIndex
  allLandmarks.sort((a, b) => {
    if (a.seriesId !== b.seriesId) {
      return a.seriesId.localeCompare(b.seriesId);
    }
    return a.pointIndex - b.pointIndex;
  });

  return {
    landmarks: allLandmarks,
    stats: statsMap,
  };
}
