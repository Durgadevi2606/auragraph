/**
 * @module adapter
 * DataSourceAdapter interface and registry (AG-API-009 §4.1).
 *
 * Third parties can support any chart library without modifying core.
 * Shell layer — references HTMLElement.
 *
 * ADAPTER CONTRACT (normative):
 * 1. detect() is synchronous, cheap, and never throws.
 * 2. extract() returns null rather than throwing when it cannot read the chart.
 * 3. An adapter must never invent or interpolate values. Unknown is null.
 * 4. Declared confidence must be honest; it drives what the user is told.
 * 5. All strings must come from textContent, never innerHTML.
 */

import type { ChartModelInput, ExtractionTier, Provenance } from './domain/model/types.js';
import { parseChartModel, type ParseResult } from './domain/model/validate.js';

export interface DataSourceAdapter {
  readonly name: string;
  readonly tier: ExtractionTier;
  readonly confidence: number;
  /** Cheap synchronous test. Must not throw. */
  detect(el: HTMLElement): boolean;
  /** Extract, or return null to fall through to the next tier. Must never fabricate. */
  extract(el: HTMLElement): ChartModelInput | null | Promise<ChartModelInput | null>;
  /** Optional: observe host-side data changes and trigger refresh. */
  watch?(el: HTMLElement, onChange: () => void): () => void;
}

/** Result of a successful ladder extraction */
export interface LadderExtractionResult {
  readonly model: ParseResult;
  readonly provenance: Provenance;
  readonly adapter: DataSourceAdapter;
}

/** Tier ordering for fallback ladder: A (highest) → E (lowest) */
const TIER_ORDER: Record<ExtractionTier, number> = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  E: 4,
};

export interface LazyAdapterDefinition {
  readonly name: string;
  readonly tier: ExtractionTier;
  readonly confidence: number;
  readonly detect: (el: HTMLElement) => boolean;
  readonly load: () => Promise<DataSourceAdapter | { default: DataSourceAdapter }>;
}

export class AdapterRegistry {
  private adapters: DataSourceAdapter[] = [];
  private lazyAdapters: LazyAdapterDefinition[] = [];

  /**
   * Register a DataSourceAdapter.
   * Later registrations take precedence on ties.
   */
  register(adapter: DataSourceAdapter): void {
    // Remove if already registered with same name
    this.adapters = this.adapters.filter((a) => a.name !== adapter.name);
    // Prepend so later registered adapters take precedence
    this.adapters.unshift(adapter);
  }

  /**
   * Register a lazy adapter loader (AG-70).
   * The adapter is dynamically imported only when detect() matches on a chart element.
   */
  registerLazy(definition: LazyAdapterDefinition): void {
    this.lazyAdapters = this.lazyAdapters.filter((d) => d.name !== definition.name);
    this.lazyAdapters.unshift(definition);
  }

  /**
   * Resolve and load matching lazy adapter for element if any.
   */
  async resolveLazyFor(el: HTMLElement): Promise<DataSourceAdapter | null> {
    for (const lazy of this.lazyAdapters) {
      try {
        if (lazy.detect(el)) {
          const mod = await lazy.load();
          const adapter = 'default' in mod ? mod.default : mod;
          this.register(adapter);
          return adapter;
        }
      } catch {
        continue;
      }
    }
    return null;
  }

  /**
   * Find the first adapter that detects the given element.
   */
  detect(el: HTMLElement): DataSourceAdapter | null {
    for (const adapter of this.adapters) {
      try {
        if (adapter.detect(el)) {
          return adapter;
        }
      } catch {
        // Contract: detect must not throw; ignore if a rogue adapter errors
        continue;
      }
    }
    return null;
  }

  /**
   * Find ALL adapters that detect the given element, ordered by tier (A→E)
   * then by confidence (highest first), then by registration order.
   */
  detectAll(el: HTMLElement): DataSourceAdapter[] {
    const detected: DataSourceAdapter[] = [];
    for (const adapter of this.adapters) {
      try {
        if (adapter.detect(el)) {
          detected.push(adapter);
        }
      } catch {
        // Contract: detect must not throw; ignore rogue adapter
        continue;
      }
    }

    // Sort by tier order (A first), then by confidence (highest first)
    detected.sort((a, b) => {
      const tierDiff = TIER_ORDER[a.tier] - TIER_ORDER[b.tier];
      if (tierDiff !== 0) return tierDiff;
      return b.confidence - a.confidence;
    });

    return detected;
  }

  /**
   * Walk the extraction ladder: try each matching adapter in tier order.
   * Returns the first successful extraction with its provenance.
   * Returns null if no adapter can extract data.
   *
   * This implements the A→B→C→D→E fallback strategy per AG-RMP-010.
   * Each adapter that fails to extract data is skipped silently,
   * and the next tier is tried.
   */
  async extractWithLadder(
    el: HTMLElement,
    forceAdapter?: string,
  ): Promise<LadderExtractionResult | null> {
    // If a specific adapter is requested, try only that one
    if (forceAdapter) {
      const adapter = this.get(forceAdapter);
      if (!adapter) return null;
      return this.tryExtract(adapter, el);
    }

    // Get all matching adapters in tier order
    let candidates = this.detectAll(el);
    if (candidates.length === 0) {
      const lazyResolved = await this.resolveLazyFor(el);
      if (lazyResolved) {
        candidates = [lazyResolved];
      } else {
        return null;
      }
    }

    // Walk the ladder: try each adapter in order
    for (const adapter of candidates) {
      const result = await this.tryExtract(adapter, el);
      if (result) return result;
    }

    return null;
  }

  /**
   * Synchronous version of extractWithLadder for backwards compatibility.
   * Only tries synchronous adapters; skips async ones.
   */
  extractWithLadderSync(
    el: HTMLElement,
    forceAdapter?: string,
  ): LadderExtractionResult | null {
    if (forceAdapter) {
      const adapter = this.get(forceAdapter);
      if (!adapter) return null;
      return this.tryExtractSync(adapter, el);
    }

    const candidates = this.detectAll(el);
    if (candidates.length === 0) return null;

    for (const adapter of candidates) {
      const result = this.tryExtractSync(adapter, el);
      if (result) return result;
    }

    return null;
  }

  /**
   * Get an adapter by name.
   */
  get(name: string): DataSourceAdapter | undefined {
    return this.adapters.find((a) => a.name === name);
  }

  /**
   * Get all registered adapters.
   */
  getAll(): readonly DataSourceAdapter[] {
    return this.adapters;
  }

  /**
   * Clear all registered adapters.
   */
  clear(): void {
    this.adapters = [];
  }

  // ── Private helpers ──

  private async tryExtract(
    adapter: DataSourceAdapter,
    el: HTMLElement,
  ): Promise<LadderExtractionResult | null> {
    try {
      const raw = await adapter.extract(el);
      if (!raw) return null;

      const parsed = parseChartModel(raw);
      return {
        model: parsed,
        provenance: this.buildProvenance(adapter, parsed.warnings),
        adapter,
      };
    } catch {
      // Adapter threw — contract violation, but we gracefully skip
      return null;
    }
  }

  private tryExtractSync(
    adapter: DataSourceAdapter,
    el: HTMLElement,
  ): LadderExtractionResult | null {
    try {
      const raw = adapter.extract(el);
      // Skip async extractions
      if (!raw || (typeof raw === 'object' && 'then' in raw)) return null;

      const parsed = parseChartModel(raw as ChartModelInput);
      return {
        model: parsed,
        provenance: this.buildProvenance(adapter, parsed.warnings),
        adapter,
      };
    } catch {
      // Adapter threw — contract violation, but we gracefully skip
      return null;
    }
  }

  private buildProvenance(
    adapter: DataSourceAdapter,
    warnings: readonly string[],
  ): Provenance {
    return {
      tier: adapter.tier,
      adapter: adapter.name,
      confidence: adapter.confidence,
      isEstimated: adapter.confidence < 0.9,
      extractedAt: Date.now(),
      warnings: [...warnings],
    };
  }
}

/** Global default registry */
export const globalAdapterRegistry = new AdapterRegistry();
