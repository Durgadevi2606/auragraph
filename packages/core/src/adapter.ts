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

import type { ChartModelInput, ExtractionTier } from './domain/model/types.js';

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

export class AdapterRegistry {
  private adapters: DataSourceAdapter[] = [];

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
}

/** Global default registry */
export const globalAdapterRegistry = new AdapterRegistry();
