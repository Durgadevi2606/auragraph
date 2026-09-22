/**
 * @module test/helpers/offline-audio
 * Deterministic OfflineAudioContext simulation and feature extraction harness.
 * Implements W3C Web Audio API specifications (AG-SDS-003, AG-QA-012 §4.2, AG-REV-001 §I-12).
 *
 * Runs fully headlessly in Node.js / Vitest with 100% deterministic PCM rendering
 * and zero external dependencies.
 */

export interface ScheduledEvent {
  type: 'setValue' | 'linearRamp' | 'exponentialRamp' | 'cancel';
  time: number;
  value?: number;
}

export class DeterministicAudioParam {
  public value: number;
  public readonly defaultValue: number;
  private readonly events: ScheduledEvent[] = [];

  constructor(defaultValue: number = 0) {
    this.defaultValue = defaultValue;
    this.value = defaultValue;
  }

  public setValueAtTime(value: number, time: number): this {
    this.events.push({ type: 'setValue', time, value });
    this.events.sort((a, b) => a.time - b.time);
    return this;
  }

  public linearRampToValueAtTime(value: number, time: number): this {
    this.events.push({ type: 'linearRamp', time, value });
    this.events.sort((a, b) => a.time - b.time);
    return this;
  }

  public exponentialRampToValueAtTime(value: number, time: number): this {
    this.events.push({ type: 'exponentialRamp', time, value });
    this.events.sort((a, b) => a.time - b.time);
    return this;
  }

  public cancelScheduledValues(time: number): this {
    const idx = this.events.findIndex((e) => e.time >= time);
    if (idx !== -1) {
      this.events.splice(idx);
    }
    return this;
  }

  public getValueAtTime(t: number): number {
    if (this.events.length === 0) return this.value;

    // Before first event
    if (t <= this.events[0]!.time) {
      return this.events[0]!.value ?? this.defaultValue;
    }

    // Find surrounding events
    let prev = this.events[0]!;
    for (let i = 1; i < this.events.length; i++) {
      const curr = this.events[i]!;
      if (t < curr.time) {
        // Interpolate between prev and curr
        const v0 = prev.value ?? this.defaultValue;
        const v1 = curr.value ?? this.defaultValue;
        const dt = curr.time - prev.time;
        if (dt <= 0) return v1;
        const alpha = Math.max(0, Math.min(1, (t - prev.time) / dt));

        if (curr.type === 'linearRamp') {
          return v0 + alpha * (v1 - v0);
        } else if (curr.type === 'exponentialRamp') {
          const safeV0 = Math.max(1e-5, Math.abs(v0));
          const safeV1 = Math.max(1e-5, Math.abs(v1));
          const sign = v1 < 0 ? -1 : 1;
          return sign * safeV0 * Math.pow(safeV1 / safeV0, alpha);
        } else {
          return v0;
        }
      }
      prev = curr;
    }

    // After last event
    return prev.value ?? this.defaultValue;
  }
}

export abstract class DeterministicAudioNode {
  public readonly context: DeterministicOfflineAudioContext;
  public readonly outputs: DeterministicAudioNode[] = [];

  constructor(context: DeterministicOfflineAudioContext) {
    this.context = context;
  }

  public connect(destination: DeterministicAudioNode | AudioParam): void {
    if (destination instanceof DeterministicAudioNode) {
      if (!this.outputs.includes(destination)) {
        this.outputs.push(destination);
      }
    }
  }

  public disconnect(): void {
    this.outputs.length = 0;
  }

  public abstract render(sampleIndex: number, sampleRate: number, time: number): [number, number];
}

export class DeterministicDestinationNode extends DeterministicAudioNode {
  public inputs: DeterministicAudioNode[] = [];

  public render(_sampleIndex: number, _sampleRate: number, _time: number): [number, number] {
    return [0, 0];
  }
}

export class DeterministicGainNode extends DeterministicAudioNode {
  public readonly gain: DeterministicAudioParam;
  public inputs: DeterministicAudioNode[] = [];

  constructor(context: DeterministicOfflineAudioContext, initialGain = 1.0) {
    super(context);
    this.gain = new DeterministicAudioParam(initialGain);
  }

  public render(sampleIndex: number, sampleRate: number, time: number): [number, number] {
    let inL = 0;
    let inR = 0;
    for (const input of this.inputs) {
      const [l, r] = input.render(sampleIndex, sampleRate, time);
      inL += l;
      inR += r;
    }
    const g = this.gain.getValueAtTime(time);
    return [inL * g, inR * g];
  }
}

export class DeterministicOscillatorNode extends DeterministicAudioNode {
  public type: OscillatorType = 'sine';
  public readonly frequency: DeterministicAudioParam;
  public readonly detune: DeterministicAudioParam;
  public startedAt: number = 0;
  public stoppedAt: number = Infinity;
  private phase: number = 0;
  private lastSampleIndex: number = -1;

  constructor(context: DeterministicOfflineAudioContext) {
    super(context);
    this.frequency = new DeterministicAudioParam(440);
    this.detune = new DeterministicAudioParam(0);
  }

  public start(time = 0): void {
    this.startedAt = time;
  }

  public stop(time = 0): void {
    this.stoppedAt = time;
  }

  public render(sampleIndex: number, sampleRate: number, time: number): [number, number] {
    if (time < this.startedAt || time >= this.stoppedAt) {
      return [0, 0];
    }

    if (this.lastSampleIndex !== sampleIndex) {
      const freq = this.frequency.getValueAtTime(time);
      const detune = this.detune.getValueAtTime(time);
      const effectiveFreq = freq * Math.pow(2, detune / 1200);

      this.phase += (2 * Math.PI * effectiveFreq) / sampleRate;
      if (this.phase >= 2 * Math.PI) {
        this.phase -= 2 * Math.PI * Math.floor(this.phase / (2 * Math.PI));
      }
      this.lastSampleIndex = sampleIndex;
    }

    let val = 0;
    switch (this.type) {
      case 'sine':
        val = Math.sin(this.phase);
        break;
      case 'triangle':
        val = (2 / Math.PI) * Math.asin(Math.sin(this.phase));
        break;
      case 'sawtooth': {
        const norm = this.phase / (2 * Math.PI);
        val = 2 * (norm - Math.floor(norm + 0.5));
        break;
      }
      case 'square':
        val = Math.sin(this.phase) >= 0 ? 1 : -1;
        break;
    }

    return [val, val];
  }
}

export class DeterministicBiquadFilterNode extends DeterministicAudioNode {
  public type: BiquadFilterType = 'lowpass';
  public readonly frequency: DeterministicAudioParam;
  public readonly Q: DeterministicAudioParam;
  public readonly gain: DeterministicAudioParam;
  public inputs: DeterministicAudioNode[] = [];

  private x1L = 0;
  private x2L = 0;
  private y1L = 0;
  private y2L = 0;
  private x1R = 0;
  private x2R = 0;
  private y1R = 0;
  private y2R = 0;

  constructor(context: DeterministicOfflineAudioContext) {
    super(context);
    this.frequency = new DeterministicAudioParam(350);
    this.Q = new DeterministicAudioParam(1);
    this.gain = new DeterministicAudioParam(0);
  }

  public render(sampleIndex: number, sampleRate: number, time: number): [number, number] {
    let inL = 0;
    let inR = 0;
    for (const input of this.inputs) {
      const [l, r] = input.render(sampleIndex, sampleRate, time);
      inL += l;
      inR += r;
    }

    const freq = Math.max(10, Math.min(sampleRate * 0.49, this.frequency.getValueAtTime(time)));
    const q = Math.max(0.001, this.Q.getValueAtTime(time));
    const w0 = (2 * Math.PI * freq) / sampleRate;
    const alpha = Math.sin(w0) / (2 * q);
    const cosW0 = Math.cos(w0);

    let b0 = 1,
      b1 = 0,
      b2 = 0,
      a0 = 1,
      a1 = 0,
      a2 = 0;

    switch (this.type) {
      case 'lowpass':
        b0 = (1 - cosW0) / 2;
        b1 = 1 - cosW0;
        b2 = (1 - cosW0) / 2;
        a0 = 1 + alpha;
        a1 = -2 * cosW0;
        a2 = 1 - alpha;
        break;
      case 'highpass':
        b0 = (1 + cosW0) / 2;
        b1 = -(1 + cosW0);
        b2 = (1 + cosW0) / 2;
        a0 = 1 + alpha;
        a1 = -2 * cosW0;
        a2 = 1 - alpha;
        break;
      case 'bandpass':
        b0 = alpha;
        b1 = 0;
        b2 = -alpha;
        a0 = 1 + alpha;
        a1 = -2 * cosW0;
        a2 = 1 - alpha;
        break;
      default:
        return [inL, inR];
    }

    const normB0 = b0 / a0;
    const normB1 = b1 / a0;
    const normB2 = b2 / a0;
    const normA1 = a1 / a0;
    const normA2 = a2 / a0;

    const outL = normB0 * inL + normB1 * this.x1L + normB2 * this.x2L - normA1 * this.y1L - normA2 * this.y2L;
    this.x2L = this.x1L;
    this.x1L = inL;
    this.y2L = this.y1L;
    this.y1L = outL;

    const outR = normB0 * inR + normB1 * this.x1R + normB2 * this.x2R - normA1 * this.y1R - normA2 * this.y2R;
    this.x2R = this.x1R;
    this.x1R = inR;
    this.y2R = this.y1R;
    this.y1R = outR;

    return [outL, outR];
  }
}

export class DeterministicStereoPannerNode extends DeterministicAudioNode {
  public readonly pan: DeterministicAudioParam;
  public inputs: DeterministicAudioNode[] = [];

  constructor(context: DeterministicOfflineAudioContext) {
    super(context);
    this.pan = new DeterministicAudioParam(0);
  }

  public render(sampleIndex: number, sampleRate: number, time: number): [number, number] {
    let inL = 0;
    let inR = 0;
    for (const input of this.inputs) {
      const [l, r] = input.render(sampleIndex, sampleRate, time);
      inL += l;
      inR += r;
    }
    const panVal = Math.max(-1, Math.min(1, this.pan.getValueAtTime(time)));
    const x = ((panVal + 1) * Math.PI) / 4;
    const gainL = Math.cos(x);
    const gainR = Math.sin(x);

    // Sum mono/stereo to panned stereo
    const mono = (inL + inR) * 0.5;
    return [mono * gainL, mono * gainR];
  }
}

export class DeterministicDynamicsCompressorNode extends DeterministicAudioNode {
  public readonly threshold: DeterministicAudioParam;
  public readonly knee: DeterministicAudioParam;
  public readonly ratio: DeterministicAudioParam;
  public readonly attack: DeterministicAudioParam;
  public readonly release: DeterministicAudioParam;
  public inputs: DeterministicAudioNode[] = [];

  private envelope: number = 0;

  constructor(context: DeterministicOfflineAudioContext) {
    super(context);
    this.threshold = new DeterministicAudioParam(-6); // -6 dBFS ceiling
    this.knee = new DeterministicAudioParam(0);
    this.ratio = new DeterministicAudioParam(20);
    this.attack = new DeterministicAudioParam(0.003); // 3 ms
    this.release = new DeterministicAudioParam(0.1); // 100 ms
  }

  public render(sampleIndex: number, sampleRate: number, time: number): [number, number] {
    let inL = 0;
    let inR = 0;
    for (const input of this.inputs) {
      const [l, r] = input.render(sampleIndex, sampleRate, time);
      inL += l;
      inR += r;
    }

    const peak = Math.max(Math.abs(inL), Math.abs(inR));
    const attackSec = Math.max(0.001, this.attack.getValueAtTime(time));
    const releaseSec = Math.max(0.001, this.release.getValueAtTime(time));

    const attackCoeff = Math.exp(-1 / (sampleRate * attackSec));
    const releaseCoeff = Math.exp(-1 / (sampleRate * releaseSec));

    if (peak > this.envelope) {
      this.envelope = attackCoeff * this.envelope + (1 - attackCoeff) * peak;
    } else {
      this.envelope = releaseCoeff * this.envelope + (1 - releaseCoeff) * peak;
    }

    const threshDb = this.threshold.getValueAtTime(time);
    const ratio = Math.max(1, this.ratio.getValueAtTime(time));
    const threshLinear = Math.pow(10, threshDb / 20);

    let gainReduction = 1.0;
    if (this.envelope > threshLinear) {
      const envDb = 20 * Math.log10(this.envelope);
      const excessDb = envDb - threshDb;
      const compressedExcessDb = excessDb / ratio;
      const targetDb = threshDb + compressedExcessDb;
      const targetLinear = Math.pow(10, targetDb / 20);
      gainReduction = targetLinear / this.envelope;
    }

    return [inL * gainReduction, inR * gainReduction];
  }
}

export class DeterministicAudioBuffer {
  public readonly numberOfChannels: number;
  public readonly length: number;
  public readonly sampleRate: number;
  public readonly duration: number;
  private readonly channels: Float32Array[];

  constructor(numberOfChannels: number, length: number, sampleRate: number) {
    this.numberOfChannels = numberOfChannels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.duration = length / sampleRate;
    this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }

  public getChannelData(channel: number): Float32Array {
    if (channel < 0 || channel >= this.numberOfChannels) {
      throw new RangeError(`Channel ${channel} out of bounds (0..${this.numberOfChannels - 1})`);
    }
    return this.channels[channel]!;
  }
}

export class DeterministicAudioBufferSourceNode extends DeterministicAudioNode {
  public buffer: DeterministicAudioBuffer | null = null;
  public startedAt: number = 0;
  public stoppedAt: number = Infinity;
  public loop: boolean = false;

  constructor(context: DeterministicOfflineAudioContext) {
    super(context);
  }

  public start(time = 0): void {
    this.startedAt = time;
  }

  public stop(time = 0): void {
    this.stoppedAt = time;
  }

  public render(_sampleIndex: number, sampleRate: number, time: number): [number, number] {
    if (!this.buffer || time < this.startedAt || time >= this.stoppedAt) {
      return [0, 0];
    }

    const elapsed = time - this.startedAt;
    let idx = Math.floor(elapsed * sampleRate);

    if (this.loop && this.buffer.length > 0) {
      idx = idx % this.buffer.length;
    }

    if (idx < 0 || idx >= this.buffer.length) {
      return [0, 0];
    }

    const ch0 = this.buffer.getChannelData(0);
    const valL = ch0[idx] ?? 0;
    const valR = this.buffer.numberOfChannels > 1 ? (this.buffer.getChannelData(1)[idx] ?? valL) : valL;

    return [valL, valR];
  }
}

/**
 * Deterministic OfflineAudioContext engine.
 * Implements BaseAudioContext interface for AuraGraph test realization.
 */
export class DeterministicOfflineAudioContext {
  public readonly numberOfChannels: number;
  public readonly length: number;
  public readonly sampleRate: number;
  public readonly destination: DeterministicDestinationNode;
  public currentTime: number = 0;
  public state: AudioContextState = 'suspended';

  private readonly allNodes: DeterministicAudioNode[] = [];

  constructor(numberOfChannels: number = 2, length: number = 44100, sampleRate: number = 44100) {
    this.numberOfChannels = numberOfChannels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.destination = new DeterministicDestinationNode(this);
    this.allNodes.push(this.destination);
  }

  public createGain(): DeterministicGainNode {
    const node = new DeterministicGainNode(this);
    this.allNodes.push(node);
    return node;
  }

  public createOscillator(): DeterministicOscillatorNode {
    const node = new DeterministicOscillatorNode(this);
    this.allNodes.push(node);
    return node;
  }

  public createBiquadFilter(): DeterministicBiquadFilterNode {
    const node = new DeterministicBiquadFilterNode(this);
    this.allNodes.push(node);
    return node;
  }

  public createStereoPanner(): DeterministicStereoPannerNode {
    const node = new DeterministicStereoPannerNode(this);
    this.allNodes.push(node);
    return node;
  }

  public createDynamicsCompressor(): DeterministicDynamicsCompressorNode {
    const node = new DeterministicDynamicsCompressorNode(this);
    this.allNodes.push(node);
    return node;
  }

  public createBuffer(channels: number, length: number, sampleRate: number): DeterministicAudioBuffer {
    return new DeterministicAudioBuffer(channels, length, sampleRate);
  }

  public createBufferSource(): DeterministicAudioBufferSourceNode {
    const node = new DeterministicAudioBufferSourceNode(this);
    this.allNodes.push(node);
    return node;
  }

  /**
   * Renders the complete audio graph into a PCM AudioBuffer.
   */
  public async startRendering(): Promise<DeterministicAudioBuffer> {
    this.state = 'running';
    const buffer = new DeterministicAudioBuffer(this.numberOfChannels, this.length, this.sampleRate);
    const outL = buffer.getChannelData(0);
    const outR = this.numberOfChannels > 1 ? buffer.getChannelData(1) : outL;

    // Connect dependencies backward from outputs
    for (const node of this.allNodes) {
      for (const dest of node.outputs) {
        if ('inputs' in dest && Array.isArray((dest as unknown as { inputs: unknown[] }).inputs)) {
          const destWithInputs = dest as unknown as { inputs: DeterministicAudioNode[] };
          if (!destWithInputs.inputs.includes(node)) {
            destWithInputs.inputs.push(node);
          }
        }
      }
    }

    // Render sample by sample
    for (let i = 0; i < this.length; i++) {
      const time = i / this.sampleRate;
      this.currentTime = time;

      let sumL = 0;
      let sumR = 0;

      for (const input of this.destination.inputs) {
        const [l, r] = input.render(i, this.sampleRate, time);
        sumL += l;
        sumR += r;
      }

      outL[i] = sumL;
      if (this.numberOfChannels > 1) {
        outR[i] = sumR;
      }
    }

    this.state = 'closed';
    return buffer;
  }
}

// ─────────────────────────────────────────────────────────────
// Audio Feature Extractors (AG-QA-012 §4.2, FR-SON-09, FR-SON-10)
// ─────────────────────────────────────────────────────────────

/**
 * Returns peak absolute amplitude across all channels.
 */
export function peakAmplitude(buffer: DeterministicAudioBuffer): number {
  let max = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      const abs = Math.abs(data[i]!);
      if (abs > max) max = abs;
    }
  }
  return max;
}

/**
 * Returns RMS power across all channels, optionally in a given time window.
 */
export function rmsAmplitude(
  buffer: DeterministicAudioBuffer,
  startMs = 0,
  endMs = buffer.duration * 1000,
): number {
  const startIdx = Math.max(0, Math.floor((startMs / 1000) * buffer.sampleRate));
  const endIdx = Math.min(buffer.length, Math.floor((endMs / 1000) * buffer.sampleRate));
  if (endIdx <= startIdx) return 0;

  let sumSquares = 0;
  let count = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = startIdx; i < endIdx; i++) {
      const s = data[i]!;
      sumSquares += s * s;
      count++;
    }
  }
  return Math.sqrt(sumSquares / Math.max(1, count));
}

/**
 * Click detection: Returns maximum sample-to-sample delta across all channels.
 * FR-SON-09 requires max delta < CLICK_THRESHOLD (0.15).
 */
export function maxSampleDelta(buffer: DeterministicAudioBuffer): number {
  let maxDelta = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 1; i < data.length; i++) {
      const delta = Math.abs(data[i]! - data[i - 1]!);
      if (delta > maxDelta) maxDelta = delta;
    }
  }
  return maxDelta;
}

/**
 * DC offset detection: Returns absolute mean sample value across all channels.
 * Must be < 0.01 per spec.
 */
export function dcOffset(buffer: DeterministicAudioBuffer): number {
  let sum = 0;
  let count = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      sum += data[i]!;
      count++;
    }
  }
  return Math.abs(sum / Math.max(1, count));
}

/**
 * Pitch extraction using normalized autocorrelation.
 * Extracts dominant frequency (f0) at a specific time offset in the audio buffer.
 *
 * @param buffer Rendered PCM buffer
 * @param timeMs Center time in milliseconds
 * @param windowMs Analysis window size in milliseconds (default 60ms)
 * @param channel Channel to analyze (default 0 = Left)
 * @returns Detected frequency in Hz, or 0 if unpitched/silent
 */
export function dominantFrequencyAt(
  buffer: DeterministicAudioBuffer,
  timeMs: number,
  windowMs = 60,
  channel = 0,
): number {
  const sampleRate = buffer.sampleRate;
  const startSample = Math.max(0, Math.floor((timeMs / 1000) * sampleRate));
  const windowSamples = Math.floor((windowMs / 1000) * sampleRate);
  const data = buffer.getChannelData(channel);

  if (startSample + windowSamples > data.length) {
    return 0;
  }

  // Extract window and remove DC
  const window = new Float32Array(windowSamples);
  let mean = 0;
  for (let i = 0; i < windowSamples; i++) {
    window[i] = data[startSample + i]!;
    mean += window[i]!;
  }
  mean /= windowSamples;
  let energy = 0;
  for (let i = 0; i < windowSamples; i++) {
    window[i] -= mean;
    energy += window[i]! * window[i]!;
  }

  // Silent threshold
  if (energy < 1e-4) return 0;

  // Lags corresponding to 50 Hz .. 4000 Hz
  const minLag = Math.max(2, Math.floor(sampleRate / 4000));
  const maxLag = Math.min(windowSamples - 2, Math.floor(sampleRate / 50));

  // 1. Calculate autocorrelation across all lags up to maxLag
  const r = new Float32Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = 0; i < windowSamples - lag; i++) {
      corr += window[i]! * window[i + lag]!;
    }
    r[lag] = corr / (windowSamples - lag);
  }

  // 2. Find valley or zero-crossing to pass the lag=0 trivial correlation
  let valleyFound = false;
  let valleyLag = minLag;
  for (let lag = 1; lag <= maxLag; lag++) {
    if (r[lag]! < 0 || r[lag]! < r[0]! * 0.4) {
      valleyFound = true;
      valleyLag = lag;
      break;
    }
  }

  const startSearchLag = Math.max(minLag, valleyLag);

  // 3. Find highest local peak after valley
  let bestLag = -1;
  let maxPeak = -1;

  for (let lag = startSearchLag; lag < maxLag; lag++) {
    const prev = r[lag - 1]!;
    const curr = r[lag]!;
    const next = r[lag + 1]!;

    if (curr > prev && curr > next && curr > 0) {
      const normalizedPeak = curr / (r[0]! || 1);
      if (normalizedPeak > maxPeak) {
        maxPeak = normalizedPeak;
        bestLag = lag;
      }
    }
  }

  if (bestLag <= 0 || maxPeak < 0.65) {
    return 0;
  }

  // Parabolic interpolation for sub-sample accuracy
  const y1 = r[bestLag - 1]!;
  const y2 = r[bestLag]!;
  const y3 = r[bestLag + 1]!;
  const denom = 2 * (2 * y2 - y1 - y3);
  const delta = Math.abs(denom) > 1e-6 ? (y3 - y1) / denom : 0;
  const refinedLag = bestLag + delta;

  return sampleRate / refinedLag;
}

/**
 * Panning verification: Returns Left channel energy ratio.
 * RMS(L) / (RMS(L) + RMS(R)).
 * 1.0 = hard left, 0.5 = center, 0.0 = hard right.
 */
export function interChannelRatio(
  buffer: DeterministicAudioBuffer,
  timeMs: number,
  windowMs = 50,
): number {
  if (buffer.numberOfChannels < 2) return 0.5;

  const rmsL = rmsAmplitude(buffer, timeMs, timeMs + windowMs);
  const endSample = Math.min(
    buffer.length,
    Math.floor(((timeMs + windowMs) / 1000) * buffer.sampleRate),
  );
  const startSample = Math.max(0, Math.floor((timeMs / 1000) * buffer.sampleRate));
  const dataR = buffer.getChannelData(1);

  let sumSqR = 0;
  let count = 0;
  for (let i = startSample; i < endSample; i++) {
    const s = dataR[i]!;
    sumSqR += s * s;
    count++;
  }
  const rmsR = Math.sqrt(sumSqR / Math.max(1, count));

  const total = rmsL + rmsR;
  if (total < 1e-6) return 0.5; // Silence is centered
  return rmsL / total;
}

/**
 * Converts dB to linear amplitude.
 */
export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

/**
 * Converts linear amplitude to dBFS.
 */
export function linearToDb(linear: number): number {
  return 20 * Math.log10(Math.max(1e-6, linear));
}
