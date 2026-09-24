/**
 * @module server/index
 * AuraGraph Vision AI Cloud Proxy Server.
 *
 * Provides a secure REST endpoint for Stage 1 (Path B) Vision AI Fallback,
 * translating chart image bitmaps into standardized AuraGraph ChartModelInput JSON.
 */

import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Load .env from cwd and package folder
const currentDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config();
dotenv.config({ path: path.resolve(currentDir, '../.env') });
dotenv.config({ path: path.resolve(currentDir, '.env') });

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import { extractChartWithGemini, type ScanChartRequest } from './gemini.js';

const app = new Hono();

// Enable CORS for all origins (extensions, web dashboards, playgrounds)
app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  }),
);

// Health check and service metadata
app.get('/', (c) => {
  return c.json({
    service: 'AuraGraph Cloud Proxy',
    version: '1.0.0',
    status: 'online',
    pipeline: 'Stage 1 (Path B) Vision AI Fallback',
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
    hasApiKey: Boolean(process.env.GEMINI_API_KEY),
  });
});

import fs from 'node:fs';

app.get('/health', (c) => {
  return c.json({ status: 'ok', uptime: process.uptime() });
});

// Serve compiled extension content script for live browser testing
app.get('/content.js', (c) => {
  const contentPath = path.resolve('apps/extension/dist/content.js');
  if (fs.existsSync(contentPath)) {
    c.header('Content-Type', 'application/javascript; charset=utf-8');
    return c.body(fs.readFileSync(contentPath, 'utf-8'));
  }
  return c.text('// content.js not built yet', 404);
});

// Serve sample raster chart image for Path B Vision AI testing
app.get('/sample-chart.png', (c) => {
  const samplePath = 'C:/Users/Durga/.gemini/antigravity-ide/brain/3be9f4da-7af9-4f15-9cd3-18ca1f835c25/.user_uploaded/media_1790152945832.png';
  if (fs.existsSync(samplePath)) {
    c.header('Content-Type', 'image/png');
    return c.body(fs.readFileSync(samplePath));
  }
  return c.text('Image not found', 404);
});

// Serve live browser test harness
app.get('/test', (c) => {
  c.header('Content-Type', 'text/html; charset=utf-8');
  return c.html(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AuraGraph Extension Live Verification Suite</title>
  <style>
    :root {
      --bg: #0f172a;
      --card-bg: #1e293b;
      --border: #334155;
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #F2619C;
    }
    body {
      margin: 0;
      padding: 0;
      font-family: system-ui, -apple-system, sans-serif;
      background: var(--bg);
      color: var(--text);
    }
    header {
      background: #111827;
      border-bottom: 1px solid var(--border);
      padding: 12px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .nav-left { display: flex; align-items: center; gap: 16px; }
    .nav-right { display: flex; align-items: center; gap: 12px; }
    .icon-btn {
      background: none;
      border: 1px solid var(--border);
      color: var(--muted);
      border-radius: 6px;
      padding: 6px;
      cursor: pointer;
      display: flex;
    }
    .avatar { width: 36px; height: 36px; border-radius: 9999px; }
    main {
      max-width: 1100px;
      margin: 0 auto;
      padding: 32px 20px;
      display: flex;
      flex-direction: column;
      gap: 32px;
    }
    .chart-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 24px;
      position: relative;
    }
    h2 { margin-top: 0; font-size: 1.25rem; color: var(--accent); }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 12px;
    }
    th, td {
      border: 1px solid var(--border);
      padding: 10px 14px;
      text-align: left;
    }
    th { background: #0f172a; color: var(--accent); }
    svg { background: #0b1120; border-radius: 8px; border: 1px solid #1e293b; }
    .img-container {
      display: flex;
      justify-content: center;
      background: #0b1120;
      padding: 16px;
      border-radius: 8px;
      border: 1px solid #1e293b;
    }
    .img-container img {
      max-width: 100%;
      height: auto;
      border-radius: 4px;
    }
  </style>
</head>
<body>
  <!-- Non-chart UI Elements (False-Positive Guard Test) -->
  <header>
    <div class="nav-left">
      <h1 style="font-size: 1.1rem; margin: 0; color: #F2619C;">📊 Analytics Dashboard</h1>
      <nav style="display: flex; gap: 12px;">
        <a href="#table-sec" style="color: var(--muted); text-decoration: none;">Table</a>
        <a href="#svg-sec" style="color: var(--muted); text-decoration: none;">SVG</a>
        <a href="#img-sec" style="color: var(--muted); text-decoration: none;">Image (AI)</a>
      </nav>
    </div>
    <div class="nav-right">
      <button class="icon-btn" id="btn-search" aria-label="Search">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
      </button>
      <button class="icon-btn" id="btn-bookmark" aria-label="Bookmark">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>
      </button>
      <img class="avatar" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='36' height='36'%3E%3Crect width='36' height='36' fill='%23F2619C'/%3E%3C/svg%3E" alt="User Avatar">
    </div>
  </header>

  <main>
    <!-- 1. Path A: Native HTML Table Chart -->
    <div class="chart-card" id="table-sec">
      <h2>1. Path A: Financial Revenue Trends (Native HTML Table)</h2>
      <table id="financial-table">
        <caption>Quarterly Cloud Services Revenue ($B)</caption>
        <thead>
          <tr>
            <th>Fiscal Quarter</th>
            <th>Cloud Revenue</th>
            <th>Operating Income</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Q1 2024</td><td>24.2</td><td>8.5</td></tr>
          <tr><td>Q2 2024</td><td>28.5</td><td>10.2</td></tr>
          <tr><td>Q3 2024</td><td>33.1</td><td>12.8</td></tr>
          <tr><td>Q4 2024</td><td>39.4</td><td>15.6</td></tr>
        </tbody>
      </table>
    </div>

    <!-- 2. Path B: Native SVG Line Chart -->
    <div class="chart-card" id="svg-sec">
      <h2>2. Path A: Energy Consumption (Native Multi-Point SVG Chart)</h2>
      <svg id="energy-chart-svg" width="600" height="250" viewBox="0 0 600 250">
        <!-- Axes -->
        <line x1="60" y1="200" x2="560" y2="200" stroke="#64748b" stroke-width="2"/>
        <line x1="60" y1="30" x2="60" y2="200" stroke="#64748b" stroke-width="2"/>
        <text x="30" y="40" fill="#94a3b8" font-size="12">100</text>
        <text x="40" y="120" fill="#94a3b8" font-size="12">50</text>
        <text x="45" y="200" fill="#94a3b8" font-size="12">0</text>
        <text x="80" y="220" fill="#94a3b8" font-size="12">2021</text>
        <text x="220" y="220" fill="#94a3b8" font-size="12">2022</text>
        <text x="360" y="220" fill="#94a3b8" font-size="12">2023</text>
        <text x="500" y="220" fill="#94a3b8" font-size="12">2024</text>
        <!-- Data Line Series -->
        <polyline
          fill="none"
          stroke="#F2619C"
          stroke-width="3"
          points="80,170 220,130 360,95 500,50"
        />
        <circle cx="80" cy="170" r="4" fill="#F2619C"/>
        <circle cx="220" cy="130" r="4" fill="#F2619C"/>
        <circle cx="360" cy="95" r="4" fill="#F2619C"/>
        <circle cx="500" cy="50" r="4" fill="#F2619C"/>
      </svg>
    </div>

    <!-- 3. Path B: Raster Chart Image (Vision AI) -->
    <div class="chart-card" id="img-sec">
      <h2>3. Path B: Banking Metrics (Raster Image Chart via Gemini Vision AI)</h2>
      <div class="img-container">
        <img
          id="sample-chart-image"
          src="/sample-chart.png"
          alt="US Non-Performing Loans and Loss Reserves Chart"
          width="640"
          height="360"
        />
      </div>
    </div>
  </main>

  <!-- Live Extension Content Script Ingestion -->
  <script src="/content.js"></script>
</body>
</html>`);
});

// Chart scan endpoint
app.post('/api/scan-chart', async (c) => {
  try {
    const body = await c.req.json<ScanChartRequest>();
    const apiKey = process.env.GEMINI_API_KEY || '';

    if (!apiKey) {
      return c.json(
        {
          success: false,
          error: 'GEMINI_API_KEY is missing on server. Set it in apps/server/.env',
        },
        500,
      );
    }

    const result = await extractChartWithGemini(body, apiKey);

    if (!result.success) {
      return c.json(result, 422);
    }

    return c.json(result);
  } catch (err: unknown) {
    return c.json(
      {
        success: false,
        error: `Server request processing failed: ${err instanceof Error ? err.message : String(err)}`,
      },
      400,
    );
  }
});

const port = Number(process.env.PORT) || 8787;

console.log(`🎧 AuraGraph Vision AI Server listening on http://localhost:${port}`);
serve({
  fetch: app.fetch,
  port,
});
