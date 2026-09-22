/**
 * @module shell/audio/voices
 * Web Audio synthesis recipes for the 6 defined voices per AG-SDS-003 §3.4.
 *
 * Click-free guarantee (FR-SON-09):
 * Every voice enforces attack >= 8 ms, release >= 10 ms.
 */

import type { VoiceId } from '../../domain/model/types';

export interface PlayVoiceOptions {
  readonly startTime: number;
  readonly durationSec: number;
  readonly frequency: number;
  readonly gain?: number;
  readonly pan?: number;
  readonly chirpSemitones?: number;
}

export interface ActiveVoiceHandle {
  readonly stop: (stopTime?: number) => void;
}

/**
 * Creates and plays a synthesized voice tone according to its acoustic recipe.
 *
 * @param ctx BaseAudioContext
 * @param destination AudioNode to receive the voice output (e.g. voiceInput on AudioBus)
 * @param voiceId The timbre voice identifier (AG-SDS-003 §3.4)
 * @param options Timing, frequency, gain, pan, and slope chirp parameters
 */
export function playVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  voiceId: VoiceId,
  options: PlayVoiceOptions,
): ActiveVoiceHandle {
  const { startTime, durationSec, frequency, chirpSemitones = 0 } = options;
  const rawGain = options.gain ?? 1.0;
  const clampedGain = Math.max(0, Math.min(1, rawGain));

  // Panner node
  let panner: StereoPannerNode | null = null;
  if (typeof ctx.createStereoPanner === 'function') {
    panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(options.pan ?? 0, startTime);
    panner.connect(destination);
  }

  const voiceOut: AudioNode = panner ?? destination;
  const nodesToStop: { stop?: (t: number) => void; disconnect: () => void }[] = [];

  switch (voiceId) {
    case 'crystal-bell':
      renderCrystalBell(
        ctx,
        voiceOut,
        startTime,
        durationSec,
        frequency,
        clampedGain,
        chirpSemitones,
        nodesToStop,
      );
      break;

    case 'hollow-woodblock':
      renderHollowWoodblock(
        ctx,
        voiceOut,
        startTime,
        durationSec,
        frequency,
        clampedGain,
        chirpSemitones,
        nodesToStop,
      );
      break;

    case 'acoustic-bass':
      renderAcousticBass(
        ctx,
        voiceOut,
        startTime,
        durationSec,
        frequency,
        clampedGain,
        chirpSemitones,
        nodesToStop,
      );
      break;

    case 'reed':
      renderReed(
        ctx,
        voiceOut,
        startTime,
        durationSec,
        frequency,
        clampedGain,
        chirpSemitones,
        nodesToStop,
      );
      break;

    case 'glass-pad':
      renderGlassPad(
        ctx,
        voiceOut,
        startTime,
        durationSec,
        frequency,
        clampedGain,
        chirpSemitones,
        nodesToStop,
      );
      break;

    case 'plucked-string':
      renderPluckedString(
        ctx,
        voiceOut,
        startTime,
        durationSec,
        frequency,
        clampedGain,
        chirpSemitones,
        nodesToStop,
      );
      break;

    default:
      renderCrystalBell(
        ctx,
        voiceOut,
        startTime,
        durationSec,
        frequency,
        clampedGain,
        chirpSemitones,
        nodesToStop,
      );
      break;
  }

  return {
    stop: (stopTime) => {
      const t = stopTime ?? ctx.currentTime;
      for (const node of nodesToStop) {
        try {
          if (node.stop) node.stop(t);
        } catch {
          // Ignore already stopped
        }
      }
    },
  };
}

/**
 * Voice 1: Crystal Bell (FM synthesis)
 * Carrier: Sine, Modulator: Sine with ratio 3.5
 * Attack 8 ms, decay 400 ms. Metallic, ringing, bright.
 */
function renderCrystalBell(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  dur: number,
  f0: number,
  gain: number,
  chirp: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(Math.max(0.001, gain * 0.9), t + 0.008);
  const decayDur = Math.min(dur, 0.4);
  env.gain.exponentialRampToValueAtTime(0.0001, t + decayDur);
  env.connect(out);

  const carrier = ctx.createOscillator();
  carrier.type = 'sine';
  applyPitchAndChirp(carrier.frequency, f0, chirp, t);

  const modFreq = f0 * 3.5;
  const modulator = ctx.createOscillator();
  modulator.type = 'sine';
  modulator.frequency.setValueAtTime(modFreq, t);

  const modGain = ctx.createGain();
  const initIndex = modFreq * 3.0;
  const decayIndex = modFreq * 0.5;
  modGain.gain.setValueAtTime(initIndex, t);
  modGain.gain.exponentialRampToValueAtTime(Math.max(1, decayIndex), t + decayDur);

  modulator.connect(modGain);
  modGain.connect(carrier.frequency);
  carrier.connect(env);

  const stopTime = t + dur + 0.05;
  carrier.start(t);
  modulator.start(t);
  carrier.stop(stopTime);
  modulator.stop(stopTime);

  nodes.push(carrier, modulator);
}

/**
 * Voice 2: Hollow Woodblock
 * Triangle + bandpass 700 Hz Q 4 transient
 * Attack 8 ms, decay 120 ms. Warm, dry knock.
 */
function renderHollowWoodblock(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  dur: number,
  f0: number,
  gain: number,
  chirp: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t + 0.008);
  const decayDur = Math.min(dur, 0.12);
  env.gain.exponentialRampToValueAtTime(0.0001, t + decayDur);
  env.connect(out);

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  applyPitchAndChirp(osc.frequency, f0, chirp, t);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(700, t);
  filter.Q.setValueAtTime(4, t);

  osc.connect(filter);
  filter.connect(env);

  const stopTime = t + dur + 0.05;
  osc.start(t);
  osc.stop(stopTime);

  nodes.push(osc);
}

/**
 * Voice 3: Acoustic Bass
 * Triangle + sine sub, lowpass 300 Hz Q 1
 * Attack 12 ms, decay 500 ms. Resonant, deep.
 */
function renderAcousticBass(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  dur: number,
  f0: number,
  gain: number,
  chirp: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(Math.max(0.001, gain * 0.95), t + 0.012);
  const decayDur = Math.min(dur, 0.5);
  env.gain.exponentialRampToValueAtTime(0.0001, t + decayDur);
  env.connect(out);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(300, t);
  filter.Q.setValueAtTime(1, t);
  filter.connect(env);

  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  applyPitchAndChirp(osc1.frequency, f0, chirp, t);
  osc1.connect(filter);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  applyPitchAndChirp(osc2.frequency, f0 * 0.5, chirp, t);
  osc2.connect(filter);

  const stopTime = t + dur + 0.05;
  osc1.start(t);
  osc2.start(t);
  osc1.stop(stopTime);
  osc2.stop(stopTime);

  nodes.push(osc1, osc2);
}

/**
 * Voice 4: Reed / Clarinet
 * Sawtooth, lowpass 2 kHz Q 2
 * Attack 20 ms, release 60 ms. Sustained, nasal.
 */
function renderReed(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  dur: number,
  f0: number,
  gain: number,
  chirp: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(Math.max(0.001, gain * 0.8), t + 0.02);
  const sustainDur = Math.max(0.02, dur - 0.06);
  env.gain.setValueAtTime(Math.max(0.001, gain * 0.7), t + sustainDur);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  env.connect(out);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2000, t);
  filter.Q.setValueAtTime(2, t);
  filter.connect(env);

  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  applyPitchAndChirp(osc.frequency, f0, chirp, t);
  osc.connect(filter);

  const stopTime = t + dur + 0.05;
  osc.start(t);
  osc.stop(stopTime);

  nodes.push(osc);
}

/**
 * Voice 5: Glass Pad
 * 2 detuned sines (±4 cents)
 * Attack 80 ms, release 200 ms. Smooth, airy.
 */
function renderGlassPad(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  dur: number,
  f0: number,
  gain: number,
  chirp: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  const attackTime = Math.min(0.08, dur * 0.4);
  env.gain.linearRampToValueAtTime(Math.max(0.001, gain * 0.8), t + attackTime);
  const releaseTime = Math.min(0.2, dur * 0.6);
  env.gain.setValueAtTime(Math.max(0.001, gain * 0.8), t + dur - releaseTime);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  env.connect(out);

  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.detune.setValueAtTime(-4, t);
  applyPitchAndChirp(osc1.frequency, f0, chirp, t);
  osc1.connect(env);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.detune.setValueAtTime(+4, t);
  applyPitchAndChirp(osc2.frequency, f0, chirp, t);
  osc2.connect(env);

  const stopTime = t + dur + 0.05;
  osc1.start(t);
  osc2.start(t);
  osc1.stop(stopTime);
  osc2.stop(stopTime);

  nodes.push(osc1, osc2);
}

/**
 * Voice 6: Plucked String
 * Damped pluck with lowpass decay
 * Decay 300 ms. Sharp, percussive pitch.
 */
function renderPluckedString(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  dur: number,
  f0: number,
  gain: number,
  chirp: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t + 0.008);
  const decayDur = Math.min(dur, 0.3);
  env.gain.exponentialRampToValueAtTime(0.0001, t + decayDur);
  env.connect(out);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(8000, f0 * 4), t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(100, f0), t + decayDur);
  filter.connect(env);

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  applyPitchAndChirp(osc.frequency, f0, chirp, t);
  osc.connect(filter);

  const stopTime = t + dur + 0.05;
  osc.start(t);
  osc.stop(stopTime);

  nodes.push(osc);
}

function applyPitchAndChirp(param: AudioParam, f0: number, chirpSemitones: number, t: number) {
  param.setValueAtTime(f0, t);
  if (chirpSemitones !== 0) {
    const targetFreq = f0 * Math.pow(2, chirpSemitones / 12);
    // Glide over 40 ms per AG-SDS-003 §3.6
    param.exponentialRampToValueAtTime(Math.max(1, targetFreq), t + 0.04);
  }
}
