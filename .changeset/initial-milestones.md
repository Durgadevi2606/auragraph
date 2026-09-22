---
"@auragraph/core": minor
"@auragraph/ui": minor
"@auragraph/adapter-chartjs": minor
"@auragraph/adapter-highcharts": minor
"@auragraph/adapter-echarts": minor
"@auragraph/adapter-plotly": minor
"@auragraph/adapter-table": minor
"@auragraph/adapter-svg": minor
---

AuraGraph Initial Release (Milestones 1-8):
- Pure domain model, schema validation, prototype pollution defense, and LTTB decimation
- Complete sonification grammar ASL-1: 6 timbres, 8 earcons, slope chirp, continuous reference drone, volume calibration tone
- Multi-series modes: solo, interleaved, concurrent (up to 3 series with refusal notices)
- Accessibility tree: roving tabindex focus-driven speech, live regions for state/errors, accessible table toggle
- Standalone mode with Web Speech API and automatic -6 dB tone bus ducking
- Full extraction ladder: Chart.js, Highcharts, ECharts, Plotly, Table/ARIA, SVG geometry inference
- Touch gesture controls: swipe-to-step, two-finger tap overview, double-tap toggle
- Voice pooling and memory optimization (heap delta <= 10MB)
- Full ESM/CJS/IIFE build matrix with Subresource Integrity (SRI) hashes
