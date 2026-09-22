/**
 * @module shell/audio/pool
 * Voice graph pooling and memory optimization (AG-63, AG-SAD-007 §5.2, NFR-PERF-07).
 *
 * Reuses audio subgraphs (filter, panner, envelope gain) keyed by voiceId to prevent
 * GC pauses and maintain heap delta <= 10 MB across 10,000-point charts.
 */

import type { VoiceId } from '../../domain/model/types.js';

export interface PooledVoiceGraph {
  readonly id: string;
  readonly voiceId: VoiceId;
  gainNode: GainNode;
  filterNode: BiquadFilterNode;
  pannerNode: StereoPannerNode;
  inUse: boolean;
  lastUsedTime: number;
}

export class VoicePool {
  private readonly ctx: BaseAudioContext;
  private readonly destination: AudioNode;
  private readonly pools: Map<VoiceId, PooledVoiceGraph[]> = new Map();
  private maxPerVoice: number;
  private totalAllocated = 0;
  private poolHits = 0;
  private poolMisses = 0;

  constructor(ctx: BaseAudioContext, destination: AudioNode, maxPerVoice = 16) {
    this.ctx = ctx;
    this.destination = destination;
    this.maxPerVoice = maxPerVoice;
  }

  /**
   * Acquires an idle voice graph from the pool or allocates a new one if pool is not full.
   */
  public acquire(voiceId: VoiceId): PooledVoiceGraph {
    let voiceList = this.pools.get(voiceId);
    if (!voiceList) {
      voiceList = [];
      this.pools.set(voiceId, voiceList);
    }

    // Look for existing inactive node
    const available = voiceList.find((v) => !v.inUse);
    if (available) {
      available.inUse = true;
      available.lastUsedTime = this.ctx.currentTime;
      this.poolHits++;
      this.resetParams(available);
      return available;
    }

    // Allocate new pooled graph
    this.poolMisses++;
    this.totalAllocated++;

    const gainNode = this.ctx.createGain();
    const filterNode = this.ctx.createBiquadFilter();
    const pannerNode = this.ctx.createStereoPanner();

    // Topology: filter -> gain -> panner -> destination
    filterNode.connect(gainNode);
    gainNode.connect(pannerNode);
    pannerNode.connect(this.destination);

    const pooled: PooledVoiceGraph = {
      id: `${voiceId}-${this.totalAllocated}`,
      voiceId,
      gainNode,
      filterNode,
      pannerNode,
      inUse: true,
      lastUsedTime: this.ctx.currentTime,
    };

    if (voiceList.length < this.maxPerVoice) {
      voiceList.push(pooled);
    }

    this.resetParams(pooled);
    return pooled;
  }

  /**
   * Returns a voice graph back to the idle pool.
   */
  public release(voice: PooledVoiceGraph): void {
    voice.inUse = false;
    this.resetParams(voice);
  }

  /**
   * Resets audio params of a pooled graph to silence and defaults.
   */
  private resetParams(voice: PooledVoiceGraph): void {
    const t = this.ctx.currentTime;
    try {
      voice.gainNode.gain.cancelScheduledValues(t);
      voice.gainNode.gain.setValueAtTime(0, t);
      voice.pannerNode.pan.cancelScheduledValues(t);
      voice.pannerNode.pan.setValueAtTime(0, t);
      voice.filterNode.frequency.cancelScheduledValues(t);
      voice.filterNode.Q.cancelScheduledValues(t);
    } catch {
      // Ignore in headless/mock environments
    }
  }

  /**
   * Resets and silences all pooled graphs immediately.
   */
  public resetAll(): void {
    for (const list of this.pools.values()) {
      for (const v of list) {
        v.inUse = false;
        this.resetParams(v);
      }
    }
  }

  public get stats() {
    return {
      totalAllocated: this.totalAllocated,
      hits: this.poolHits,
      misses: this.poolMisses,
      activeCount: Array.from(this.pools.values()).flatMap((l) => l.filter((v) => v.inUse)).length,
    };
  }

  /**
   * Destroys all pooled nodes and disconnects graphs.
   */
  public destroy(): void {
    this.resetAll();
    for (const list of this.pools.values()) {
      for (const v of list) {
        try {
          v.filterNode.disconnect();
          v.gainNode.disconnect();
          v.pannerNode.disconnect();
        } catch {
          // Ignore
        }
      }
    }
    this.pools.clear();
  }
}
