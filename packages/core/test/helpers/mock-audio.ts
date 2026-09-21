/**
 * @module test/helpers/mock-audio
 * Standards-compliant Web Audio API mock for headless unit testing.
 * Records scheduled AudioParam automation points and node topologies.
 */

export interface ScheduledParamCall {
  readonly method: string;
  readonly value?: number;
  readonly time: number;
}

export class MockAudioParam {
  public value: number;
  public readonly calls: ScheduledParamCall[] = [];

  constructor(initialValue: number = 0) {
    this.value = initialValue;
  }

  public setValueAtTime(value: number, time: number): this {
    this.value = value;
    this.calls.push({ method: 'setValueAtTime', value, time });
    return this;
  }

  public linearRampToValueAtTime(value: number, time: number): this {
    this.value = value;
    this.calls.push({ method: 'linearRampToValueAtTime', value, time });
    return this;
  }

  public exponentialRampToValueAtTime(value: number, time: number): this {
    this.value = value;
    this.calls.push({ method: 'exponentialRampToValueAtTime', value, time });
    return this;
  }

  public cancelScheduledValues(time: number): this {
    this.calls.push({ method: 'cancelScheduledValues', time });
    return this;
  }
}

export class MockAudioNode {
  public readonly ctx: MockAudioContext;
  public readonly connectedTo: MockAudioNode[] = [];

  constructor(ctx: MockAudioContext) {
    this.ctx = ctx;
  }

  public connect(destination: MockAudioNode | AudioParam): void {
    if (destination instanceof MockAudioNode) {
      this.connectedTo.push(destination);
    }
  }

  public disconnect(): void {
    this.connectedTo.length = 0;
  }
}

export class MockGainNode extends MockAudioNode {
  public readonly gain: MockAudioParam;

  constructor(ctx: MockAudioContext, initialGain: number = 1.0) {
    super(ctx);
    this.gain = new MockAudioParam(initialGain);
  }
}

export class MockOscillatorNode extends MockAudioNode {
  public type: OscillatorType = 'sine';
  public readonly frequency: MockAudioParam;
  public readonly detune: MockAudioParam;
  public startedAt: number | null = null;
  public stoppedAt: number | null = null;

  constructor(ctx: MockAudioContext) {
    super(ctx);
    this.frequency = new MockAudioParam(440);
    this.detune = new MockAudioParam(0);
  }

  public start(time: number = 0): void {
    this.startedAt = time;
  }

  public stop(time: number = 0): void {
    this.stoppedAt = time;
  }
}

export class MockBiquadFilterNode extends MockAudioNode {
  public type: BiquadFilterType = 'lowpass';
  public readonly frequency: MockAudioParam;
  public readonly Q: MockAudioParam;
  public readonly gain: MockAudioParam;

  constructor(ctx: MockAudioContext) {
    super(ctx);
    this.frequency = new MockAudioParam(350);
    this.Q = new MockAudioParam(1);
    this.gain = new MockAudioParam(0);
  }
}

export class MockDynamicsCompressorNode extends MockAudioNode {
  public readonly threshold: MockAudioParam;
  public readonly knee: MockAudioParam;
  public readonly ratio: MockAudioParam;
  public readonly attack: MockAudioParam;
  public readonly release: MockAudioParam;

  constructor(ctx: MockAudioContext) {
    super(ctx);
    this.threshold = new MockAudioParam(-24);
    this.knee = new MockAudioParam(30);
    this.ratio = new MockAudioParam(12);
    this.attack = new MockAudioParam(0.003);
    this.release = new MockAudioParam(0.25);
  }
}

export class MockStereoPannerNode extends MockAudioNode {
  public readonly pan: MockAudioParam;

  constructor(ctx: MockAudioContext) {
    super(ctx);
    this.pan = new MockAudioParam(0);
  }
}

export class MockAudioBuffer {
  public readonly numberOfChannels: number;
  public readonly length: number;
  public readonly sampleRate: number;
  private readonly data: Float32Array;

  constructor(numberOfChannels: number, length: number, sampleRate: number) {
    this.numberOfChannels = numberOfChannels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.data = new Float32Array(length);
  }

  public getChannelData(_channel: number): Float32Array {
    return this.data;
  }
}

export class MockAudioBufferSourceNode extends MockAudioNode {
  public buffer: MockAudioBuffer | null = null;
  public startedAt: number | null = null;
  public stoppedAt: number | null = null;

  constructor(ctx: MockAudioContext) {
    super(ctx);
  }

  public start(time: number = 0): void {
    this.startedAt = time;
  }

  public stop(time: number = 0): void {
    this.stoppedAt = time;
  }
}

export class MockAudioContext {
  public currentTime: number = 0;
  public sampleRate: number = 44100;
  public state: AudioContextState = 'running';
  public readonly destination: MockAudioNode;

  public createdNodes: MockAudioNode[] = [];

  constructor() {
    this.destination = new MockAudioNode(this);
  }

  public createGain(): MockGainNode {
    const node = new MockGainNode(this);
    this.createdNodes.push(node);
    return node;
  }

  public createOscillator(): MockOscillatorNode {
    const node = new MockOscillatorNode(this);
    this.createdNodes.push(node);
    return node;
  }

  public createBiquadFilter(): MockBiquadFilterNode {
    const node = new MockBiquadFilterNode(this);
    this.createdNodes.push(node);
    return node;
  }

  public createDynamicsCompressor(): MockDynamicsCompressorNode {
    const node = new MockDynamicsCompressorNode(this);
    this.createdNodes.push(node);
    return node;
  }

  public createStereoPanner(): MockStereoPannerNode {
    const node = new MockStereoPannerNode(this);
    this.createdNodes.push(node);
    return node;
  }

  public createBuffer(channels: number, length: number, sampleRate: number): MockAudioBuffer {
    return new MockAudioBuffer(channels, length, sampleRate);
  }

  public createBufferSource(): MockAudioBufferSourceNode {
    const node = new MockAudioBufferSourceNode(this);
    this.createdNodes.push(node);
    return node;
  }

  public resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }

  public suspend(): Promise<void> {
    this.state = 'suspended';
    return Promise.resolve();
  }

  public close(): Promise<void> {
    this.state = 'closed';
    return Promise.resolve();
  }

  public advanceTime(seconds: number): void {
    this.currentTime += seconds;
  }
}
