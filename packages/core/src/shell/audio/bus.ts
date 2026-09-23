/**
 * @module shell/audio/bus
 * Mixing bus, gain scaling, and master DynamicsCompressor limiter per AG-SDS-003 §8.
 *
 * Architecture:
 * [voice]  -> [gain: 1/sqrt(active_voices)] -> [pan] -+
 * [earcon] -> [gain: -4 dB]                 -> [pan] -+-> [bus gain]
 * [drone]  -> [gain: -18 dB]                         -+      |
 *                                                           v
 *                                    [DynamicsCompressor: thr -6 dB, ratio 20,
 *                                     knee 0, attack 3 ms, release 100 ms]
 *                                                           |
 *                                                           v
 *                                          [master gain (user volume)]
 *                                                           |
 *                                                           v
 *                                                    [destination]
 *
 * Guarantees -3 dBFS ceiling and click-free volume changes.
 */

export const EARCON_RELATIVE_GAIN_DB = -4;
export const EARCON_RELATIVE_GAIN = Math.pow(10, EARCON_RELATIVE_GAIN_DB / 20); // ~0.631

export const DRONE_RELATIVE_GAIN_DB = -18;
export const DRONE_RELATIVE_GAIN = Math.pow(10, DRONE_RELATIVE_GAIN_DB / 20); // ~0.126

export const COMPRESSOR_THRESHOLD_DB = -6;
export const COMPRESSOR_RATIO = 20;
export const COMPRESSOR_KNEE = 0;
export const COMPRESSOR_ATTACK_SEC = 0.003; // 3 ms
export const COMPRESSOR_RELEASE_SEC = 0.1; // 100 ms

export interface AudioBusNodes {
  readonly voiceInput: GainNode;
  readonly earconInput: GainNode;
  readonly droneInput: GainNode;
  readonly busGain: GainNode;
  readonly compressor: DynamicsCompressorNode;
  readonly masterGain: GainNode;
}

export class AudioBus {
  public readonly ctx: BaseAudioContext;
  public readonly nodes: AudioBusNodes;
  private _userVolume: number = 0.7;

  /** Returns the last user-set master volume level (0–1). */
  public get userVolume(): number {
    return this._userVolume;
  }

  constructor(ctx: BaseAudioContext, destination?: AudioNode) {
    this.ctx = ctx;

    const voiceInput = ctx.createGain();
    voiceInput.gain.value = 1.0;

    const earconInput = ctx.createGain();
    earconInput.gain.value = EARCON_RELATIVE_GAIN;

    const droneInput = ctx.createGain();
    droneInput.gain.value = DRONE_RELATIVE_GAIN;

    const busGain = ctx.createGain();
    busGain.gain.value = 1.0;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = COMPRESSOR_THRESHOLD_DB;
    compressor.ratio.value = COMPRESSOR_RATIO;
    compressor.knee.value = COMPRESSOR_KNEE;
    compressor.attack.value = COMPRESSOR_ATTACK_SEC;
    compressor.release.value = COMPRESSOR_RELEASE_SEC;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.7; // Default volume per DEFAULT_PREFERENCES

    // Wire topology
    voiceInput.connect(busGain);
    earconInput.connect(busGain);
    droneInput.connect(busGain);
    busGain.connect(compressor);
    compressor.connect(masterGain);

    const dest = destination ?? ctx.destination;
    masterGain.connect(dest);

    this.nodes = {
      voiceInput,
      earconInput,
      droneInput,
      busGain,
      compressor,
      masterGain,
    };
  }

  /**
   * Adjusts master user volume with a smooth 10ms click-free ramp.
   * @param volume Volume level in [0, 1]
   */
  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.7));
    this._userVolume = clamped;
    const now = this.ctx.currentTime;
    this.nodes.masterGain.gain.cancelScheduledValues(now);
    this.nodes.masterGain.gain.setValueAtTime(this.nodes.masterGain.gain.value, now);
    this.nodes.masterGain.gain.linearRampToValueAtTime(clamped, now + 0.01);
  }

  /**
   * Alias for setVolume per public API contract.
   */
  public setMasterVolume(volume: number): void {
    this.setVolume(volume);
  }

  /**
   * Stops all active audio output with a 10ms ramp-down.
   */
  public stopAll(): void {
    const now = this.ctx.currentTime;
    this.nodes.masterGain.gain.cancelScheduledValues(now);
    this.nodes.masterGain.gain.setValueAtTime(this.nodes.masterGain.gain.value, now);
    this.nodes.masterGain.gain.linearRampToValueAtTime(0, now + 0.01);
  }

  /**
   * Ducks the tone bus gain (default -6 dB) during Standalone Mode speech (AG-REV-001 §50, AG-55).
   * @param depthDb Ducking depth in dB (default -6 dB)
   * @param rampSec Attack ramp duration in seconds (default 20ms)
   */
  public duck(depthDb = -6, rampSec = 0.02): void {
    const targetGain = Math.pow(10, depthDb / 20);
    const now = this.ctx.currentTime;
    this.nodes.busGain.gain.cancelScheduledValues(now);
    this.nodes.busGain.gain.setValueAtTime(this.nodes.busGain.gain.value, now);
    this.nodes.busGain.gain.linearRampToValueAtTime(targetGain, now + rampSec);
  }

  /**
   * Restores tone bus gain to 1.0 (0 dB) after speech finishes.
   * @param rampSec Release ramp duration in seconds (default 50ms)
   */
  public unduck(rampSec = 0.05): void {
    const now = this.ctx.currentTime;
    this.nodes.busGain.gain.cancelScheduledValues(now);
    this.nodes.busGain.gain.setValueAtTime(this.nodes.busGain.gain.value, now);
    this.nodes.busGain.gain.linearRampToValueAtTime(1.0, now + rampSec);
  }

  /**
   * Sets the active series voice count to normalize concurrent energy (1 / sqrt(N)).
   * @param activeVoices Number of simultaneous voices
   */
  public setActiveVoices(activeVoices: number): void {
    const count = Math.max(1, activeVoices);
    const gain = 1 / Math.sqrt(count);
    const now = this.ctx.currentTime;
    this.nodes.voiceInput.gain.cancelScheduledValues(now);
    this.nodes.voiceInput.gain.setValueAtTime(this.nodes.voiceInput.gain.value, now);
    this.nodes.voiceInput.gain.linearRampToValueAtTime(gain, now + 0.01);
  }

  /**
   * Disconnects all nodes to free memory upon instance destruction.
   */
  public disconnect(): void {
    try {
      this.nodes.voiceInput.disconnect();
      this.nodes.earconInput.disconnect();
      this.nodes.droneInput.disconnect();
      this.nodes.busGain.disconnect();
      this.nodes.compressor.disconnect();
      this.nodes.masterGain.disconnect();
    } catch {
      // Ignore disconnection errors during teardown
    }
  }
}
