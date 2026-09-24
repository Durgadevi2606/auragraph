/**
 * @module shell/audio/earcons
 * Synthesis recipes for the 8 landmark earcons per AG-SDS-003 §3.5.
 *
 * Rules:
 * - Played over the series voice at -4 dB relative (handled by AudioBus earconInput)
 * - Offset +15 ms from tone onset so series timbre is identified first
 * - Critical rule (AG-REV-001 §S-5): Null/missing data is pitchless by construction
 */

import type { EarconId } from '../../domain/model/types';

export interface PlayEarconOptions {
  readonly startTime: number;
  readonly pan?: number;
}

export interface ActiveEarconHandle {
  readonly stop: (stopTime?: number) => void;
}

// Cached white noise buffer per AudioContext
const noiseBufferCache = new WeakMap<BaseAudioContext, AudioBuffer>();

function getOrCreateNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseBufferCache.get(ctx);
  if (buf) return buf;

  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.floor(sampleRate * 0.5); // 500 ms noise buffer
  buf = ctx.createBuffer(1, length, sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  noiseBufferCache.set(ctx, buf);
  return buf;
}

/**
 * Synthesizes and plays a landmark earcon.
 *
 * @param ctx BaseAudioContext
 * @param destination AudioNode (e.g. earconInput on AudioBus)
 * @param earconId Landmark earcon identifier
 * @param options Timing and panning options
 */
export function playEarcon(
  ctx: BaseAudioContext,
  destination: AudioNode,
  earconId: EarconId,
  options: PlayEarconOptions,
): ActiveEarconHandle {
  // Spec: offset +15 ms so series timbre is identified first
  const t = options.startTime + 0.015;

  let panner: StereoPannerNode | null = null;
  if (typeof ctx.createStereoPanner === 'function') {
    panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(options.pan ?? 0, t);
    panner.connect(destination);
  }

  const earconOut: AudioNode = panner ?? destination;
  const nodesToStop: { stop?: (t: number) => void; disconnect: () => void }[] = [];

  switch (earconId) {
    case 'bell-flourish':
      // Global max: 3 ascending pentatonic notes (e.g. C6, E6, G6), bright FM, 180 ms
      renderBellFlourish(ctx, earconOut, t, nodesToStop);
      break;

    case 'bass-drop':
      // Global min: 2 descending low notes, 220 ms
      renderBassDrop(ctx, earconOut, t, nodesToStop);
      break;

    case 'single-bell-ping':
      // Local max: single bell ping, 90 ms
      renderSingleBellPing(ctx, earconOut, t, nodesToStop);
      break;

    case 'single-low-thud':
      // Local min: single low thud, 90 ms
      renderSingleLowThud(ctx, earconOut, t, nodesToStop);
      break;

    case 'double-tick':
      // Inflection: 2x 40 ms woodblock tick, 60 ms apart
      renderDoubleTick(ctx, earconOut, t, nodesToStop);
      break;

    case 'noise-tick':
      // Zero-cross: filtered noise tick, 50 ms, bandpass 1.2 kHz
      renderNoiseTick(ctx, earconOut, t, nodesToStop);
      break;

    case 'detuned-shimmer':
      // Statistical outlier: dyad +6 cents, 140 ms
      renderDetunedShimmer(ctx, earconOut, t, nodesToStop);
      break;

    case 'noise-hiss':
      // Null / missing: low-level noise hiss, 120 ms, unpitched
      renderNoiseHiss(ctx, earconOut, t, nodesToStop);
      break;
  }

  return {
    stop: (stopTime) => {
      const stopT = stopTime ?? ctx.currentTime;
      for (const n of nodesToStop) {
        try {
          if (n.stop) n.stop(stopT);
        } catch {
          // Ignore
        }
      }
    },
  };
}

/** 1. Global Maximum: Bell flourish (3 ascending pentatonic notes, 180 ms) */
function renderBellFlourish(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const freqs = [1046.5, 1318.5, 1567.98]; // C6, E6, G6
  const noteDur = 0.06; // 60 ms each -> total 180 ms

  for (let i = 0; i < freqs.length; i++) {
    const noteStart = t + i * noteDur;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqs[i]!, noteStart);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, noteStart);
    env.gain.exponentialRampToValueAtTime(0.35, noteStart + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, noteStart + noteDur);

    osc.connect(env);
    env.connect(out);

    osc.start(noteStart);
    osc.stop(noteStart + noteDur + 0.01);
    nodes.push(osc);
  }
}

/** 2. Global Minimum: Bass drop (2 descending low notes, 220 ms) */
function renderBassDrop(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const freqs = [130.81, 87.31]; // C3 down to F2
  const noteDur = 0.11;

  for (let i = 0; i < freqs.length; i++) {
    const noteStart = t + i * noteDur;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqs[i]!, noteStart);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, noteStart);
    env.gain.exponentialRampToValueAtTime(0.4, noteStart + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, noteStart + noteDur);

    osc.connect(env);
    env.connect(out);

    osc.start(noteStart);
    osc.stop(noteStart + noteDur + 0.01);
    nodes.push(osc);
  }
}

/** 3. Local Maximum: Single bell ping (90 ms) */
function renderSingleBellPing(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1318.5, t); // E6

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.6, t + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

  osc.connect(env);
  env.connect(out);

  osc.start(t);
  osc.stop(t + 0.1);
  nodes.push(osc);
}

/** 4. Local Minimum: Single low thud (90 ms) */
function renderSingleLowThud(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(98.0, t); // G2

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.7, t + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

  osc.connect(env);
  env.connect(out);

  osc.start(t);
  osc.stop(t + 0.1);
  nodes.push(osc);
}

/** 5. Inflection Point: Double tick (2x 40 ms ticks, 60 ms apart) */
function renderDoubleTick(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  for (let i = 0; i < 2; i++) {
    const tickStart = t + i * 0.06;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(800, tickStart);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, tickStart);
    env.gain.exponentialRampToValueAtTime(0.5, tickStart + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, tickStart + 0.04);

    osc.connect(env);
    env.connect(out);

    osc.start(tickStart);
    osc.stop(tickStart + 0.05);
    nodes.push(osc);
  }
}

/** 6. Zero Crossing: Filtered noise tick (50 ms, bandpass 1.2 kHz) */
function renderNoiseTick(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const noiseBuf = getOrCreateNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1200, t);
  filter.Q.setValueAtTime(3, t);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(0.7, t + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);

  src.connect(filter);
  filter.connect(env);
  env.connect(out);

  src.start(t);
  src.stop(t + 0.06);
  nodes.push(src);
}

/** 7. Statistical Outlier: Detuned shimmer (dyad +6 cents, 140 ms) */
function renderDetunedShimmer(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const baseFreq = 880; // A5

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(0.6, t + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  env.connect(out);

  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(baseFreq, t);
  osc1.detune.setValueAtTime(-3, t);
  osc1.connect(env);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(baseFreq, t);
  osc2.detune.setValueAtTime(+3, t);
  osc2.connect(env);

  osc1.start(t);
  osc2.start(t);
  osc1.stop(t + 0.15);
  osc2.stop(t + 0.15);

  nodes.push(osc1, osc2);
}

/** 8. Null / Missing Data: Low-level noise hiss (120 ms, unpitched) */
function renderNoiseHiss(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  nodes: { stop?: (t: number) => void; disconnect: () => void }[],
) {
  const noiseBuf = getOrCreateNoiseBuffer(ctx);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(600, t);
  filter.Q.setValueAtTime(1.5, t);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(0.3, t + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

  src.connect(filter);
  filter.connect(env);
  env.connect(out);

  src.start(t);
  src.stop(t + 0.13);
  nodes.push(src);
}
