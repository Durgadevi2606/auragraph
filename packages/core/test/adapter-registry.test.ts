// @vitest-environment happy-dom
/**
 * Tests for AdapterRegistry ladder extraction (AG-30)
 */
import { describe, it, expect } from 'vitest';
import { AdapterRegistry, type DataSourceAdapter } from '../src/adapter.js';

function mockAdapter(
  name: string,
  tier: 'A' | 'B' | 'C' | 'D' | 'E',
  confidence: number,
  detects: boolean,
  extracts: boolean,
): DataSourceAdapter {
  return {
    name,
    tier,
    confidence,
    detect: () => detects,
    extract: () =>
      extracts
        ? {
            title: `From ${name}`,
            type: 'line' as const,
            xAxis: { label: 'X', type: 'category' as const },
            yAxis: { label: 'Y' },
            series: [
              {
                name: 'Series 1',
                points: [
                  { x: 'A', y: 1 },
                  { x: 'B', y: 2 },
                ],
              },
            ],
          }
        : null,
  };
}

describe('AG-30: AdapterRegistry + Fallback Ladder', () => {
  describe('register()', () => {
    it('registers an adapter', () => {
      const registry = new AdapterRegistry();
      const adapter = mockAdapter('test', 'A', 1.0, true, true);
      registry.register(adapter);
      expect(registry.get('test')).toBe(adapter);
    });

    it('replaces adapter with same name', () => {
      const registry = new AdapterRegistry();
      const a1 = mockAdapter('test', 'A', 0.9, true, true);
      const a2 = mockAdapter('test', 'A', 0.95, true, true);
      registry.register(a1);
      registry.register(a2);
      expect(registry.get('test')).toBe(a2);
      expect(registry.getAll()).toHaveLength(1);
    });
  });

  describe('detect()', () => {
    it('returns the first adapter that detects', () => {
      const registry = new AdapterRegistry();
      registry.register(mockAdapter('a', 'A', 1.0, false, true));
      registry.register(mockAdapter('b', 'B', 0.9, true, true));
      const result = registry.detect(document.createElement('div'));
      expect(result?.name).toBe('b');
    });

    it('returns null when no adapter detects', () => {
      const registry = new AdapterRegistry();
      registry.register(mockAdapter('a', 'A', 1.0, false, true));
      expect(registry.detect(document.createElement('div'))).toBeNull();
    });

    it('ignores adapters that throw in detect()', () => {
      const registry = new AdapterRegistry();
      const throwingAdapter: DataSourceAdapter = {
        name: 'thrower',
        tier: 'A',
        confidence: 1.0,
        detect: () => {
          throw new Error('boom');
        },
        extract: () => null,
      };
      registry.register(throwingAdapter);
      registry.register(mockAdapter('b', 'B', 0.9, true, true));
      const result = registry.detect(document.createElement('div'));
      expect(result?.name).toBe('b');
    });
  });

  describe('detectAll()', () => {
    it('returns adapters sorted by tier then confidence', () => {
      const registry = new AdapterRegistry();
      registry.register(mockAdapter('c', 'C', 0.7, true, true));
      registry.register(mockAdapter('a1', 'A', 0.9, true, true));
      registry.register(mockAdapter('a2', 'A', 0.95, true, true));
      registry.register(mockAdapter('b', 'B', 0.85, true, true));

      const all = registry.detectAll(document.createElement('div'));
      expect(all.map((a) => a.name)).toEqual(['a2', 'a1', 'b', 'c']);
    });

    it('excludes adapters that do not detect', () => {
      const registry = new AdapterRegistry();
      registry.register(mockAdapter('a', 'A', 1.0, true, true));
      registry.register(mockAdapter('b', 'B', 0.9, false, true));

      const all = registry.detectAll(document.createElement('div'));
      expect(all).toHaveLength(1);
      expect(all[0].name).toBe('a');
    });
  });

  describe('extractWithLadderSync()', () => {
    it('returns the first successful extraction in tier order', () => {
      const registry = new AdapterRegistry();
      registry.register(mockAdapter('c', 'C', 0.7, true, true));
      registry.register(mockAdapter('a', 'A', 1.0, true, false)); // detects but fails extract
      registry.register(mockAdapter('b', 'B', 0.9, true, true));

      const result = registry.extractWithLadderSync(document.createElement('div'));
      expect(result).not.toBeNull();
      expect(result!.adapter.name).toBe('b'); // A failed, B succeeded
      expect(result!.provenance.tier).toBe('B');
      expect(result!.provenance.confidence).toBe(0.9);
    });

    it('returns null when no adapter can extract', () => {
      const registry = new AdapterRegistry();
      registry.register(mockAdapter('a', 'A', 1.0, true, false));
      registry.register(mockAdapter('b', 'B', 0.9, true, false));

      const result = registry.extractWithLadderSync(document.createElement('div'));
      expect(result).toBeNull();
    });

    it('uses forced adapter when specified', () => {
      const registry = new AdapterRegistry();
      registry.register(mockAdapter('a', 'A', 1.0, true, true));
      registry.register(mockAdapter('b', 'B', 0.9, true, true));

      const result = registry.extractWithLadderSync(document.createElement('div'), 'b');
      expect(result).not.toBeNull();
      expect(result!.adapter.name).toBe('b');
    });

    it('returns null when forced adapter not found', () => {
      const registry = new AdapterRegistry();
      registry.register(mockAdapter('a', 'A', 1.0, true, true));

      const result = registry.extractWithLadderSync(document.createElement('div'), 'nonexistent');
      expect(result).toBeNull();
    });

    it('builds correct provenance', () => {
      const registry = new AdapterRegistry();
      registry.register(mockAdapter('test', 'B', 0.85, true, true));

      const result = registry.extractWithLadderSync(document.createElement('div'));
      expect(result).not.toBeNull();
      expect(result!.provenance.tier).toBe('B');
      expect(result!.provenance.adapter).toBe('test');
      expect(result!.provenance.confidence).toBe(0.85);
      expect(result!.provenance.isEstimated).toBe(true); // 0.85 < 0.9
      expect(typeof result!.provenance.extractedAt).toBe('number');
    });

    it('gracefully handles adapters that throw during extraction', () => {
      const registry = new AdapterRegistry();
      const thrower: DataSourceAdapter = {
        name: 'thrower',
        tier: 'A',
        confidence: 1.0,
        detect: () => true,
        extract: () => {
          throw new Error('extraction error');
        },
      };
      registry.register(thrower);
      registry.register(mockAdapter('fallback', 'B', 0.9, true, true));

      const result = registry.extractWithLadderSync(document.createElement('div'));
      expect(result).not.toBeNull();
      expect(result!.adapter.name).toBe('fallback'); // Fell through to B
    });
  });

  describe('extractWithLadder() async', () => {
    it('resolves with async extraction result', async () => {
      const registry = new AdapterRegistry();
      const asyncAdapter: DataSourceAdapter = {
        name: 'async-test',
        tier: 'A',
        confidence: 0.95,
        detect: () => true,
        extract: () =>
          Promise.resolve({
            title: 'Async Chart',
            type: 'line' as const,
            xAxis: { label: 'X', type: 'category' as const },
            yAxis: { label: 'Y' },
            series: [{ name: 'S1', points: [{ x: 'A', y: 1 }] }],
          }),
      };
      registry.register(asyncAdapter);

      const result = await registry.extractWithLadder(document.createElement('div'));
      expect(result).not.toBeNull();
      expect(result!.model.model.title).toBe('Async Chart');
    });
  });

  describe('registerLazy() (AG-70)', () => {
    it('lazily loads and registers adapter upon detection during ladder extraction', async () => {
      const registry = new AdapterRegistry();
      let loadCount = 0;

      registry.registerLazy({
        name: 'lazy-custom',
        tier: 'B',
        confidence: 0.95,
        detect: (el) => el.classList.contains('is-lazy-chart'),
        load: async () => {
          loadCount++;
          return mockAdapter('lazy-custom', 'B', 0.95, true, true);
        },
      });

      const nonMatching = document.createElement('div');
      const matching = document.createElement('div');
      matching.className = 'is-lazy-chart';

      // Non-matching element should not trigger loader
      const result1 = await registry.extractWithLadder(nonMatching);
      expect(result1).toBeNull();
      expect(loadCount).toBe(0);

      // Matching element should resolve lazy adapter and extract
      const result2 = await registry.extractWithLadder(matching);
      expect(result2).not.toBeNull();
      expect(loadCount).toBe(1);
      expect(result2!.adapter.name).toBe('lazy-custom');
      expect(registry.get('lazy-custom')).toBeDefined();
    });
  });

  describe('clear()', () => {
    it('removes all adapters', () => {
      const registry = new AdapterRegistry();
      registry.register(mockAdapter('a', 'A', 1.0, true, true));
      registry.register(mockAdapter('b', 'B', 0.9, true, true));
      registry.clear();
      expect(registry.getAll()).toHaveLength(0);
    });
  });
});
