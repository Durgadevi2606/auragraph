# AuraGraph CDN Distribution & SRI Reference (AG-72)

This document contains official CDN links and **Subresource Integrity (SRI)** hashes for AuraGraph distribution bundles.

Use these tags to embed AuraGraph without a build step while guaranteeing tamper-proof execution.

## Quick Start (Core + UI)

```html
<!-- AuraGraph Core -->
<script
  src="https://cdn.jsdelivr.net/npm/@auragraph/core@0.0.1/dist/index.global.js"
  crossorigin="anonymous"
  integrity="sha384-AA+OZkA54UU41yOLhj5p+yBw3zry1HVcEtYZyUelyKdgiawozTuv7RvGQV4UPCWS">
</script>

<!-- AuraGraph Accessible UI (Optional) -->
<script
  src="https://cdn.jsdelivr.net/npm/@auragraph/ui@0.0.1/dist/index.global.js"
  crossorigin="anonymous"
  integrity="sha384-pj0mRTvzwIVRnfAtweuU7LjD91pOS12FNBPMXRIn+pRHlO/5vSHzG0b4Gq+mgmDK">
</script>
```

---

## Complete Distributable Hashes

| Package | CDN URL | Global Var | SRI Hash (SHA-384) |
|---|---|---|---|
| `@auragraph/core` | [Link](https://cdn.jsdelivr.net/npm/@auragraph/core@0.0.1/dist/index.global.js) | `AuraGraph` | `sha384-AA+OZkA54UU41yOLhj5p+yBw3zry1HVcEtYZyUelyKdgiawozTuv7RvGQV4UPCWS` |
| `@auragraph/ui` | [Link](https://cdn.jsdelivr.net/npm/@auragraph/ui@0.0.1/dist/index.global.js) | `AuraGraphUI` | `sha384-pj0mRTvzwIVRnfAtweuU7LjD91pOS12FNBPMXRIn+pRHlO/5vSHzG0b4Gq+mgmDK` |
| `@auragraph/adapter-chartjs` | [Link](https://cdn.jsdelivr.net/npm/@auragraph/adapter-chartjs@0.0.1/dist/index.global.js) | `AuraGraphAdapterChartJS` | `sha384-SFPP2pQX1SLDJDb/WotDe0eHS+wHFVKuvwdggwKmPJu7N+Xc+mN/9Km/ar+JUOrk` |
| `@auragraph/adapter-highcharts` | [Link](https://cdn.jsdelivr.net/npm/@auragraph/adapter-highcharts@0.0.1/dist/index.global.js) | `AuraGraphAdapterHighcharts` | `sha384-jqs0hk8TW+uO/DJQy79/fmjjkKeVOOUkKc0TUF+imKm8GYDAZyaJzzzJQxME9QJU` |
| `@auragraph/adapter-echarts` | [Link](https://cdn.jsdelivr.net/npm/@auragraph/adapter-echarts@0.0.1/dist/index.global.js) | `AuraGraphAdapterECharts` | `sha384-O0SI+6Wv3b3ohav5PCjDdrAODVcNyDVYJpJY7hRxa8HInV0zusGj03gpg4rDIWKH` |
| `@auragraph/adapter-plotly` | [Link](https://cdn.jsdelivr.net/npm/@auragraph/adapter-plotly@0.0.1/dist/index.global.js) | `AuraGraphAdapterPlotly` | `sha384-oiNfjbvwA+/+K1iw8s5uQR4ngOO1+BNRgb5cviTqXnCEo4m8dHOPZN6/mpT5HN4j` |
| `@auragraph/adapter-table` | [Link](https://cdn.jsdelivr.net/npm/@auragraph/adapter-table@0.0.1/dist/index.global.js) | `AuraGraphAdapterTable` | `sha384-DrLg5cMgPAfKW5fZHnPLp1gm/LJBborXM8E40yUiB0G2N6sufv5inuTaOzinSaHu` |
| `@auragraph/adapter-svg` | [Link](https://cdn.jsdelivr.net/npm/@auragraph/adapter-svg@0.0.1/dist/index.global.js) | `AuraGraphAdapterSVG` | `sha384-cPiWMQyVjLMxRH9F8n2ONa5FMszv8NaNqX3OEJwu/pcqabCP38PqETrvpTEHSPYL` |
