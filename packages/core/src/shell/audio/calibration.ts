/**
 * @module shell/audio/calibration
 * Volume calibration test tone per AG-SDS-003 §8 (AG-61).
 *
 * Rules:
 * - 440 Hz (standard A4 pitch) pure sine wave.
 * - Standard 500 ms duration with click-free 15 ms attack and 30 ms release ramps.
 * - Routed through AudioBus to reflect active master volume and limiter staging.
 */

export interface CalibrationOptions {
  readonly startTime?: number;
  readonly durationSec?: number;
  readonly frequency?: number;
}

export interface CalibrationHandle {
  readonly stop: (stopTime?: number) => void;
}

/**
 * Plays a standard volume calibration test tone.
 *
 * @param ctx BaseAudioContext
 * @param destination AudioNode receiving the tone (e.g. bus.nodes.voiceInput)
 * @param options Timing and pitch options (defaults to 440 Hz, 500 ms)
 */
export function playCalibrationTone(
  ctx: BaseAudioContext,
  destination: AudioNode,
  options?: CalibrationOptions,
): CalibrationHandle {
  const startTime = options?.startTime ?? ctx.currentTime;
  const durationSec = options?.durationSec ?? 0.5; // 500 ms
  const frequency = options?.frequency ?? 440; // 440 Hz standard A4
  const attackSec = 0.015; // 15 ms attack
  const releaseSec = 0.03; // 30 ms release

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, startTime);

  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(0.0001, startTime);
  gainNode.gain.linearRampToValueAtTime(0.8, startTime + attackSec);
  const sustainEnd = Math.max(startTime + attackSec, startTime + durationSec - releaseSec);
  gainNode.gain.setValueAtTime(0.8, sustainEnd);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gainNode);
  gainNode.connect(destination);

  osc.start(startTime);
  const stopTime = startTime + durationSec + 0.01;
  osc.stop(stopTime);

  let isStopped = false;

  return {
    stop: (st?: number) => {
      if (isStopped) return;
      isStopped = true;
      const t = st ?? ctx.currentTime;
      try {
        gainNode.gain.cancelScheduledValues(t);
        gainNode.gain.setValueAtTime(gainNode.gain.value, t);
        gainNode.gain.linearRampToValueAtTime(0.0001, t + 0.01);
        osc.stop(t + 0.02);
      } catch {
        try {
          osc.stop();
        } catch {
          // Ignore
        }
      }
    },
  };
}
