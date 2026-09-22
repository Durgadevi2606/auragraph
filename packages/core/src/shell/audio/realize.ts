/**
 * @module shell/audio/realize
 * Realizes AudioEvents using Web Audio nodes via the mixing bus.
 * Works with AudioContext or OfflineAudioContext.
 */

import type { AudioEvent } from '../../domain/model/types';
import type { AudioBus } from './bus';
import { playEarcon } from './earcons';
import { playVoice } from './voices';

export interface RealizedEventHandle {
  readonly stop: (stopTime?: number) => void;
}

/**
 * Realizes a single domain AudioEvent by scheduling its voice and/or earcon nodes.
 *
 * @param ctx BaseAudioContext (live or offline)
 * @param bus AudioBus mixing graph
 * @param event AudioEvent to schedule
 * @param baseAudioTime AudioContext reference time corresponding to plan startMs = 0
 */
export function realizeEvent(
  ctx: BaseAudioContext,
  bus: AudioBus,
  event: AudioEvent,
  baseAudioTime: number,
): RealizedEventHandle {
  const startTime = baseAudioTime + event.startMs / 1000;
  const durationSec = event.durationMs / 1000;
  const handles: { stop: (t?: number) => void }[] = [];

  // 1. Play pitched voice tone (if frequency is not null)
  if (event.frequency !== null && Number.isFinite(event.frequency)) {
    const voiceHandle = playVoice(ctx, bus.nodes.voiceInput, event.voiceId, {
      startTime,
      durationSec,
      frequency: event.frequency,
      gain: event.gain,
      pan: event.pan,
      chirpSemitones: event.chirpSemitones,
    });
    handles.push(voiceHandle);
  }

  // 2. Play earcon overlay (if present)
  if (event.earconId !== null) {
    const earconHandle = playEarcon(ctx, bus.nodes.earconInput, event.earconId, {
      startTime,
      pan: event.pan,
    });
    handles.push(earconHandle);
  }

  return {
    stop: (stopTime) => {
      for (const h of handles) {
        h.stop(stopTime);
      }
    },
  };
}
