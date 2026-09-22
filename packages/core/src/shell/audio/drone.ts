/**
 * @module shell/audio/drone
 * Continuous low-frequency reference drone per AG-SDS-003 §3.7 (AG-53).
 *
 * Rules:
 * - Pure sine oscillator at data mean pitch or nominal baseline.
 * - Connected to AudioBus droneInput (-18 dB relative gain).
 * - Enforces >= 20 ms attack and release ramps to eliminate clicks.
 * - Supports dynamic pitch updates as series or cursor changes.
 */

export interface DroneOptions {
  readonly startTime?: number;
  readonly gain?: number;
  readonly attackSec?: number;
}

export interface DroneHandle {
  readonly stop: (stopTime?: number) => void;
  readonly setFrequency: (freq: number, rampTimeSec?: number) => void;
}

/**
 * Starts a continuous reference drone tone.
 *
 * @param ctx BaseAudioContext (live or offline)
 * @param destination AudioNode receiving the drone (e.g. bus.nodes.droneInput)
 * @param frequency Frequency in Hz corresponding to data mean/baseline
 * @param options Timing and gain options
 */
export function startReferenceDrone(
  ctx: BaseAudioContext,
  destination: AudioNode,
  frequency: number,
  options?: DroneOptions,
): DroneHandle {
  const startTime = options?.startTime ?? ctx.currentTime;
  const attackSec = options?.attackSec ?? 0.03; // 30 ms smooth fade-in
  const targetGain = Math.max(0, Math.min(1, options?.gain ?? 1.0));

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(Math.max(20, Math.min(2000, frequency)), startTime);

  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(0.0001, startTime);
  gainNode.gain.linearRampToValueAtTime(targetGain, startTime + attackSec);

  osc.connect(gainNode);
  gainNode.connect(destination);

  osc.start(startTime);

  let isStopped = false;

  return {
    stop: (stopTime?: number) => {
      if (isStopped) return;
      isStopped = true;

      const stopT = stopTime ?? ctx.currentTime;
      const releaseSec = 0.03; // 30 ms fade-out

      try {
        gainNode.gain.cancelScheduledValues(stopT);
        gainNode.gain.setValueAtTime(gainNode.gain.value, stopT);
        gainNode.gain.linearRampToValueAtTime(0.0001, stopT + releaseSec);
        osc.stop(stopT + releaseSec + 0.01);
      } catch {
        // Fallback immediate stop
        try {
          osc.stop();
        } catch {
          // Ignore
        }
      }
    },

    setFrequency: (newFreq: number, rampTimeSec = 0.05) => {
      if (isStopped) return;
      const now = ctx.currentTime;
      const safeFreq = Math.max(20, Math.min(2000, newFreq));
      try {
        osc.frequency.cancelScheduledValues(now);
        osc.frequency.setValueAtTime(osc.frequency.value, now);
        osc.frequency.linearRampToValueAtTime(safeFreq, now + rampTimeSec);
      } catch {
        osc.frequency.setValueAtTime(safeFreq, now);
      }
    },
  };
}
