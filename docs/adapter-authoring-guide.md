# AuraGraph Adapter Authoring Guide (AG-75)

This guide documents how to create, test, and register custom DataSourceAdapters for AuraGraph.

By implementing the `DataSourceAdapter` interface, third-party developers can support any chart library or custom canvas/SVG renderer without modifying AuraGraph core.

---

## 1. The 5 Normative Rules (Non-Negotiable)

Every DataSourceAdapter must strictly uphold the following rules:

1. **`detect(el: HTMLElement): boolean` must be synchronous, cheap, and never throw.**
   - Run simple DOM checks (e.g. `el.classList.contains(...)`, checking for library instance expando properties, or SVG attributes).
   - If an error occurs, catch it and return `false`. Never crash the detection ladder.

2. **`extract(el: HTMLElement)` returns `null` on failure rather than throwing.**
   - If data structures are unreadable, corrupted, or unsupported, return `null`.
   - Returning `null` signals AuraGraph to gracefully fall through to the next tier on the extraction ladder (e.g., from Tier B library adapter to Tier C ARIA/Table, and finally Tier D SVG geometry inference).

3. **Never invent, hallucinate, or interpolate data values.**
   - Missing, NaN, or non-finite data points must be represented as `{ y: null }` (data gaps).
   - Fabricating points breaks user trust and destroys accessibility accuracy.

4. **Declared confidence must be honest and calibrated.**
   - Tier A (Explicit data / schema): `confidence = 1.0`
   - Tier B (Direct chart library instance extraction): `confidence >= 0.85`
   - Tier C (Table/ARIA extraction): `confidence >= 0.70`
   - Tier D (SVG geometry inference): `confidence <= 0.60`
   - Declared confidence is communicated honestly to blind and low-vision users.

5. **Sanitization: extract text only via `textContent`, never `innerHTML`.**
   - Extracting text via `innerHTML` or `dangerouslySetInnerHTML` introduces XSS vulnerabilities.
   - All string fields (titles, axis labels, point labels) must be sanitized and length-capped.

---

## 2. TypeScript Adapter Template

```typescript
import type { DataSourceAdapter, ChartModelInput, ExtractionTier } from '@auragraph/core';

export class MyCustomChartAdapter implements DataSourceAdapter {
  readonly name = 'my-custom-chart';
  readonly tier: ExtractionTier = 'B';
  readonly confidence = 0.90;

  detect(el: HTMLElement): boolean {
    try {
      // Check for library container or canvas marker
      return (
        el.classList.contains('my-chart-container') ||
        el.querySelector('canvas.my-chart-canvas') !== null
      );
    } catch {
      return false;
    }
  }

  extract(el: HTMLElement): ChartModelInput | null {
    try {
      // Access chart instance or attributes
      const chartInstance = (el as any).__myChartInstance;
      if (!chartInstance || !chartInstance.data) {
        return null; // Fall through gracefully to next tier
      }

      const points = chartInstance.data.map((val: number | null, idx: number) => ({
        x: chartInstance.labels?.[idx] ?? idx,
        y: typeof val === 'number' && Number.isFinite(val) ? val : null,
      }));

      return {
        title: chartInstance.title?.text ?? 'Custom Chart',
        type: 'line',
        series: [
          {
            name: chartInstance.seriesName ?? 'Series 1',
            points,
          },
        ],
      };
    } catch {
      return null;
    }
  }
}
```

---

## 3. Registering Your Adapter

### Synchronous Eager Registration

```typescript
import { AuraGraph } from '@auragraph/core';
import { MyCustomChartAdapter } from './my-adapter';

// Register globally before attaching
AuraGraph.register(new MyCustomChartAdapter());
```

### Lazy On-Demand Registration (AG-70)

Avoid bundle bloat by dynamically loading your adapter only when its chart is detected in the DOM:

```typescript
import { globalAdapterRegistry } from '@auragraph/core';

globalAdapterRegistry.registerLazy({
  name: 'my-custom-chart',
  tier: 'B',
  confidence: 0.90,
  detect: (el) => el.classList.contains('my-chart-container'),
  load: async () => {
    const { MyCustomChartAdapter } = await import('./my-adapter');
    return new MyCustomChartAdapter();
  },
});
```

---

## 4. Verification & Testing

Every custom adapter should include a test suite with at least 10 fixtures covering:
1. Standard single-series line chart.
2. Multi-series grouped/stacked chart.
3. Chart with missing data points (`null`, `NaN`, gaps).
4. Unlabeled axes and default fallbacks.
5. Large data sets (>= 500 points).
6. Non-matching DOM element (verifying `detect()` returns `false` without throwing).
