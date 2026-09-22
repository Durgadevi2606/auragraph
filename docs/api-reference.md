# AuraGraph API Reference (AG-74)

Complete technical API reference for `@auragraph/core` and `@auragraph/ui`.

---

## 1. Top-Level Entry Points (`@auragraph/core`)

### `AuraGraph.attach(target, options?): AuraGraphInstance`

Attaches the AuraGraph accessible sonification engine to an HTML container element, canvas, or CSS selector string.

```typescript
const instance = AuraGraph.attach('#my-chart-container', {
  data?: ChartModelInput;
  adapter?: string;
  audio?: {
    volume?: number;           // 0..1, default 0.7
    speed?: number;            // 0.5..3.0, default 1.0
    scale?: 'pentatonic' | 'diatonic' | 'chromatic';
    referenceDrone?: boolean;  // default false
    monoSafe?: boolean;        // default false
    calmMode?: boolean;        // default false
    multiSeriesMode?: 'solo' | 'interleaved' | 'concurrent';
  };
  speech?: {
    mode?: 'auto' | 'screen-reader' | 'standalone';
    verbosity?: 'terse' | 'normal' | 'verbose';
    locale?: string;
    announceAnchors?: boolean;
  };
  onReady?: (event: ReadyEvent) => void;
  onError?: (event: AuraGraphError) => void;
  onTierChange?: (event: TierChangeEvent) => void;
  onPlaybackEnd?: (event: PlaybackEndEvent) => void;
});
```

### `AuraGraph.attachAll(selector, options?): AuraGraphInstance[]`

Finds all matching elements on the page and initializes AuraGraph on each. Elements failing extraction are skipped gracefully.

### `AuraGraph.register(adapter: DataSourceAdapter): void`

Registers a custom chart adapter globally.

### `AuraGraph.detachAll(): void`

Silences and detaches all active AuraGraph instances across the document.

---

## 2. `AuraGraphInstance` Interface

### Properties

| Property | Type | Description |
|---|---|---|
| `id` | `string` | Unique instance ID (e.g. `ag-1`) |
| `model` | `Readonly<ChartModel>` | Validated, sanitized domain chart model |
| `provenance` | `Readonly<Provenance>` | Extraction tier (`A`..`E`), adapter name, and confidence (0..1) |
| `status` | `'initializing' \| 'ready' \| 'playing' \| 'paused' \| 'error'` | Current engine state |
| `preferences` | `Readonly<Preferences>` | Current audio and speech preferences |
| `cursorState` | `Readonly<CursorState>` | Current series index and point index |
| `tier` | `0 \| 1 \| 2 \| 3 \| 4` | Active sonification tier |
| `speechMode` | `'screen-reader' \| 'standalone'` | Effective speech mode determined by preference and heuristics |

### Playback & Exploration Methods

- `playOverview(): Promise<void>` — Plays Tier 1 continuous spatialized audio overview.
- `playDigest(): Promise<void>` — Plays Tier 2 landmark digest (peaks, troughs, inflections).
- `pause(): void` — Pauses current playback.
- `stop(): void` — Silences audio in &le; 100ms (WCAG 1.4.2) and resets tier to 0.
- `next(): void` / `previous(): void` — Steps cursor to next / previous data point.
- `jumpForward(): void` / `jumpBackward(): void` — Jumps cursor by 10% of series length.
- `first(): void` / `last(): void` — Jumps cursor to first / last data point.
- `nextSeries(): void` / `prevSeries(): void` — Switches active data series.
- `nextLandmark(): void` / `prevLandmark(): void` — Navigates to next landmark (max/min/inflection).
- `soloSeries(index: number | null): void` — Solos single series (`0..N-1`) or unsolos (`null`).
- `announce(text: string, options?): void` — Speaks announcement via screen reader live region or standalone Web Speech with -6 dB self-ducking.
- `playCalibrationTone(): Promise<CalibrationHandle>` — Plays 440 Hz volume calibration tone.
- `updatePreferences(updates): void` — Dynamically updates volume, speed, scale, drone, calm mode, or speech mode.
- `getTable(): HTMLTableElement` — Returns accessible HTML data table element.
- `detach()` / `destroy()` — Unmounts DOM tree, stops audio, removes event listeners, and releases voice pools.

---

## 3. UI Controls (`@auragraph/ui`)

### `mountControlBar(instance, options?): AuraGraphUIHandle`

Mounts an accessible Shadow DOM toolbar above/below the chart:

```typescript
import { mountControlBar } from '@auragraph/ui';

const uiHandle = mountControlBar(instance, {
  container?: HTMLElement;
  showMirror?: boolean;
});

// Teardown
uiHandle.unmount();
```

---

## 4. Adapter Interface (`@auragraph/core`)

```typescript
export interface DataSourceAdapter {
  readonly name: string;
  readonly tier: 'A' | 'B' | 'C' | 'D' | 'E';
  readonly confidence: number;
  detect(el: HTMLElement): boolean;
  extract(el: HTMLElement): ChartModelInput | null | Promise<ChartModelInput | null>;
  watch?(el: HTMLElement, onChange: () => void): () => void;
}
```
