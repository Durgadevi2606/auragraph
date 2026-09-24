# AuraGraph (Prototype Submission)

> **Accessible Non-Visual Web Chart Sonification, Spoken Voice Digest & AI Vision Extension**  
> Designed for blind, low-vision, and neurodivergent users.

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![WCAG 2.1 AA](https://img.shields.io/badge/Accessibility-WCAG%202.1%20AA-success.svg)]()
[![Documentation](https://img.shields.io/badge/Documentation-User_Guide_PDF-orange.svg)](AuraGraph_User_Guide.pdf)

---

## 📄 Prototype Submission Remarks

This ZIP archive contains the **complete prototype project submission for AuraGraph**, including:
1. **Full Source Code**: Monorepo with core sonification engine (`packages/core`), chart adapters (`packages/adapter-*`), accessible UI components (`packages/ui`), Chrome extension (`apps/extension`), and local Vision AI proxy server (`apps/server`).
2. **Pre-Built Distribution Packages**: `apps/extension/dist/` is pre-compiled and ready to load immediately into Google Chrome without waiting for rebuilds.
3. **Publication-Grade User Guide**: [AuraGraph_User_Guide.pdf](AuraGraph_User_Guide.pdf) and [docs/AuraGraph_User_Guide.pdf](docs/AuraGraph_User_Guide.pdf), featuring an in-depth breakdown of every UI icon, button, keyboard shortcut, touch gesture, and beginner step-by-step instructions.
4. **Environment Templates**: `.env.example` in root and `apps/server/.env.example` for instant setup of Google Gemini Vision AI.

---

## 🌟 Key Innovations & The 3-Tier Model

Traditional screen readers encounter web graphics and merely read vague alt-text like *"Image of graph"*, completely hiding the underlying trends, peaks, and numerical values. AuraGraph transforms any visualization into an intuitive, multi-modal cognitive hierarchy:

```
┌────────────────────────────────────────────────────────────────────────┐
│  Tier 1: Pure Sound Overview (Spacebar)                                │
│  - Musical pitch sweeps from left to right ear (3 to 5 seconds).       │
│  - Pitch frequency maps to numerical value (high note = peak).         │
├────────────────────────────────────────────────────────────────────────┤
│  Tier 2: Shape Voice Digest (Key: S)                                   │
│  - Speaks the exact chart type FIRST ("This is a bar graph titled...") │
│  - Describes overall trajectory, global peak location, and inflections.│
├────────────────────────────────────────────────────────────────────────┤
│  Tier 3: Granular Statistical Details (Key: D / Arrow Keys)            │
│  - Detailed coordinates, min/max values, mean average, and delta %.    │
│  - Arrow keys step point-by-point with discrete tones & live readout.  │
│  - Toggle accessible semantic WCAG HTML table + CSV download (Key: T). │
└────────────────────────────────────────────────────────────────────────┘
```

### Dual Ingestion Engine
- **Client-Side Native DOM Charts**: Directly ingests Chart.js, ECharts, Highcharts, Plotly, and raw SVG/HTML tables with zero latency and zero data leaving the device.
- **Server-Side Gemini Vision AI**: Scans raster images (JPEG, PNG, web screenshots, Google Images) using Google Gemini 2.5 / 3 Flash with multi-model failover to extract data series and chart types automatically.

---

## 🚀 Quick-Start Guide (Running the Prototype)

### 1. Prerequisites
- **Node.js** (v18.0.0 or higher)
- **pnpm** package manager (`npm install -g pnpm`)
- **Google Chrome** or any Chromium browser (Brave, Edge)

### 2. Loading the Extension in Chrome
Because the extension is already pre-compiled in `apps/extension/dist/`:
1. Open Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked** (top-left button).
4. Select the directory: `blind/apps/extension/dist`.
5. The **AuraGraph Extension** is now active across all browser tabs!

### 3. Running the Vision AI Proxy Server (For Image Scanning)
1. Open a terminal in `apps/server/`.
2. Configure your Gemini API key in `apps/server/.env` (or copy `.env.example` to `.env`):
   ```bash
   PORT=8787
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3-flash-preview
   ```
3. Start the server daemon:
   ```bash
   pnpm --filter @auragraph/server dev
   ```
   Server will announce: `🎧 AuraGraph Vision AI Server listening on http://localhost:8787`.

### 4. (Optional) Rebuilding the Entire Project from Source
```bash
# Install all monorepo dependencies
pnpm install

# Build all packages, core library, extension, and server
pnpm build
```

---

## ⌨️ Controls & Shortcuts Reference

| Action | Keyboard Shortcut | Mobile Touch Gesture | Description |
| :--- | :--- | :--- | :--- |
| **Sound Overview** | `Space` | Double-Tap (1 finger) | Plays Tier 1 continuous pitch frequency overview |
| **Shape Voice Digest** | `S` | Three-Finger Tap | Speaks chart type and trajectory narrative |
| **Detailed Breakdown** | `D` | Long Press (600ms) | Speaks coordinates, max/min, and statistical averages |
| **Step Backward / Forward** | `←` / `→` | Swipe Left / Right | Moves point-by-point with note & coordinate announcement |
| **Jump Landmark** | `L` / `Shift+L` | Swipe Up / Down | Jumps directly to nearest peak, trough, or inflection |
| **Toggle Data Table** | `T` | Tap "Data Table" button | Opens accessible HTML table with CSV download |
| **Emergency Mute** | `Escape` | Two-Finger Tap or "Stop" | Instantly mutes all audio oscillators & speech in <100ms |
| **Playback Speed** | `[` / `]` | Drag speed slider | Adjusts tempo from 0.50x to 3.00x |

---

## 📂 Repository & Project Structure

```
blind/
├── AuraGraph_User_Guide.pdf      # Complete 5-page publication-grade PDF manual
├── README.md                     # Project submission overview & setup
├── .env.example                  # Environment configuration template
├── package.json                  # Root monorepo configuration
├── pnpm-workspace.yaml           # pnpm workspace definition
├── apps/
│   ├── extension/                # Chrome MV3 Extension
│   │   ├── src/                  # Background service worker, content scripts, UI overlay
│   │   └── dist/                 # Pre-compiled extension bundle (Load Unpacked)
│   └── server/                   # Vision AI Express Proxy Server
│       ├── src/                  # Gemini Vision API integration & extraction schema
│       └── dist/                 # Compiled server output
├── packages/
│   ├── core/                     # Core Sonification Engine & Web Audio Synthesizer
│   ├── ui/                       # Accessible floating overlay & roving tabindex controls
│   ├── adapter-chartjs/          # Chart.js native DOM adapter
│   ├── adapter-echarts/          # Apache ECharts native DOM adapter
│   ├── adapter-highcharts/       # Highcharts native DOM adapter
│   ├── adapter-plotly/           # Plotly.js native DOM adapter
│   ├── adapter-svg/              # Raw SVG line/path parser
│   └── adapter-table/            # Semantic HTML table parser
├── docs/
│   ├── AuraGraph_User_Guide.pdf  # PDF user guide in documentation folder
│   └── images/                   # Screenshots & interface illustrations
└── scripts/
    └── generate_user_guide_pdf.py# Automated PDF generator script
```

---

## 👥 Authors & Team

- **PRANESH M S** — Lead Engineering & Product
- **Durgadevi B** — Research, UX & Accessibility

---

## 📜 License

This project is licensed under the **Apache-2.0 License**. See [LICENSE](LICENSE) for details.
