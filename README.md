# AuraGraph

> Zero-Training, Screen-Reader-First Accessible Web Chart Sonification Engine

An embeddable JavaScript library that makes web charts explorable by ear and keyboard for blind and low-vision users. One script tag and one function call makes any chart on a page navigable through the user's own screen reader — with no training, no installation, and no data ever leaving the browser.

## Quick Start

```html
<script type="module">
  import { AuraGraph } from 'https://cdn.jsdelivr.net/npm/@auragraph/core@1/+esm';
  import { chartjsAdapter } from 'https://cdn.jsdelivr.net/npm/@auragraph/adapter-chartjs@1/+esm';
  AuraGraph.register(chartjsAdapter);
  AuraGraph.attachAll('canvas.chart');
</script>
```

## The Five Principles

1. **Never compete with the screen reader** — we yield; the user's AT speaks
2. **No information exists only in sound** — every audio cue has a text/braille equivalent
3. **Zero training** — if it needs a tutorial or musical knowledge, it's wrong
4. **Data never leaves the device** — unless the user explicitly says so
5. **Honesty over polish** — estimated data is labelled estimated

## Sound Grammar (ASL-1)

| Channel            | Carries                | Never Carries   |
| ------------------ | ---------------------- | --------------- |
| **Timbre**         | Series identity        | Value, landmark |
| **Pitch**          | Y value                | Series identity |
| **Stereo pan**     | X position (redundant) | Value           |
| **Earcon overlay** | Landmark type          | Series identity |

## Project Status

🔴 Sprint 0 — Hackathon build in progress

## License

Apache-2.0

## Team

- **PRANESH M S** — Lead Engineering & Product
- **Durgadevi B** — Research, UX & Accessibility
