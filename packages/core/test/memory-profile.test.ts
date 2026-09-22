import { describe, it, expect } from 'vitest';
import { VoicePool } from '../src/shell/audio/pool.js';
import { DeterministicOfflineAudioContext } from './helpers/offline-audio.js';

describe('AG-63: Voice Pooling & Memory Profiling (NFR-PERF-07)', () => {
  it('reuses inactive nodes and reports pool hits', () => {
    const ctx = new DeterministicOfflineAudioContext(2, 44100, 44100);
    const dest = ctx.createGain();
    const pool = new VoicePool(ctx as unknown as BaseAudioContext, dest as unknown as AudioNode, 8);

    // Acquire first voice -> pool miss (allocation)
    const v1 = pool.acquire('sine-flute');
    expect(pool.stats.totalAllocated).toBe(1);
    expect(pool.stats.misses).toBe(1);
    expect(pool.stats.hits).toBe(0);

    // Release back
    pool.release(v1);

    // Acquire again -> pool hit!
    const v2 = pool.acquire('sine-flute');
    expect(v2.id).toBe(v1.id);
    expect(pool.stats.totalAllocated).toBe(1);
    expect(pool.stats.hits).toBe(1);

    pool.destroy();
  });

  it('maintains heap delta <= 10 MB across 10,000 point allocations (NFR-PERF-07)', () => {
    const ctx = new DeterministicOfflineAudioContext(2, 44100, 44100);
    const dest = ctx.createGain();
    const pool = new VoicePool(ctx as unknown as BaseAudioContext, dest as unknown as AudioNode, 16);

    const initialMemory = process.memoryUsage().heapUsed;

    // Simulate 10,000 rapid data point audio voice acquisitions and releases
    for (let i = 0; i < 10000; i++) {
      const voice = pool.acquire('warm-saw');
      pool.release(voice);
    }

    const finalMemory = process.memoryUsage().heapUsed;
    const deltaMb = (finalMemory - initialMemory) / (1024 * 1024);

    expect(pool.stats.hits).toBe(9999);
    expect(pool.stats.totalAllocated).toBe(1);
    // Heap delta should be negligible (< 10 MB limit)
    expect(deltaMb).toBeLessThan(10);

    pool.destroy();
  });
});
