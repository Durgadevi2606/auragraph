/**
 * @module server/index
 * AuraGraph Vision AI Cloud Proxy Server.
 *
 * Provides a secure REST endpoint for Stage 1 (Path B) Vision AI Fallback,
 * translating chart image bitmaps into standardized AuraGraph ChartModelInput JSON.
 */

import 'dotenv/config';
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
    model: 'gemini-1.5-flash',
    hasApiKey: Boolean(process.env.GEMINI_API_KEY),
  });
});

app.get('/health', (c) => {
  return c.json({ status: 'ok', uptime: process.uptime() });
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
