/**
 * @module server/gemini
 * Vision AI Chart Extractor for AuraGraph (Stage 1, Path B).
 *
 * Uses Gemini 1.5 Flash to extract numerical coordinates, titles, axes,
 * and multi-series curves from raster image charts into standardized ChartModelInput JSON.
 */

import { parseChartModel, type ChartModelInput } from '@auragraph/core';

export interface ScanChartRequest {
  imageBase64?: string;
  mimeType?: string;
  imageUrl?: string;
}

export interface ScanChartResult {
  success: boolean;
  data?: ChartModelInput;
  error?: string;
}

const EXTRACTION_PROMPT = `You are a precise data extraction engine for AuraGraph, an accessible audio sonification system for blind users.
Analyze this chart image and extract all numerical data points into the following JSON schema:

{
  "title": "Exact title of the chart or descriptive summary",
  "type": "line",
  "xAxis": {
    "label": "X-axis label (e.g., Year, Month, Category)",
    "type": "category"
  },
  "yAxis": {
    "label": "Y-axis label (e.g., $ billion, Percentage, Count)",
    "unit": "Unit symbol if present (e.g., %, $, K, M, B)"
  },
  "series": [
    {
      "name": "Series name from legend or chart line label",
      "points": [
        { "x": "X value label (e.g. '2017', 'Jan', 'Q1')", "y": 1.25 }
      ]
    }
  ]
}

Strict Rules:
1. Extract ALL visible data points in chronological order from left to right.
2. For multiple series (different colored lines or bars), create a separate series object for each with its legend name.
3. If points represent bars, convert them to sequential points.
4. "y" MUST be a number (float or integer), or null if data is missing or broken.
5. Return ONLY pure, valid JSON conforming to the schema above.`;

export async function extractChartWithGemini(
  req: ScanChartRequest,
  apiKey: string,
): Promise<ScanChartResult> {
  if (!apiKey) {
    return {
      success: false,
      error: 'GEMINI_API_KEY is not configured on the server. Please set it in apps/server/.env',
    };
  }

  let base64Data = req.imageBase64;
  let mime = req.mimeType || 'image/png';

  // If imageUrl was provided, fetch the image bytes directly
  if (!base64Data && req.imageUrl) {
    try {
      const imgRes = await fetch(req.imageUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AuraGraph-Proxy/1.0',
        },
      });
      if (!imgRes.ok) {
        return {
          success: false,
          error: `Failed to fetch image from URL: ${imgRes.status} ${imgRes.statusText}`,
        };
      }
      const buffer = await imgRes.arrayBuffer();
      base64Data = Buffer.from(buffer).toString('base64');
      const contentType = imgRes.headers.get('content-type');
      if (contentType) mime = contentType.split(';')[0] || mime;
    } catch (err: unknown) {
      return {
        success: false,
        error: `Could not download chart image: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (!base64Data) {
    return {
      success: false,
      error: 'No image data provided. Please provide imageBase64 or imageUrl.',
    };
  }

  // Clean data URL prefix if present
  if (base64Data.includes(',')) {
    const parts = base64Data.split(',');
    base64Data = parts[1] || base64Data;
    const match = parts[0]?.match(/:(.*?);/);
    if (match?.[1]) mime = match[1];
  }

  const primaryModel = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
  const modelsToTry = [primaryModel, 'gemini-3.5-flash-lite'];

  const requestBody = {
    contents: [
      {
        parts: [
          { text: EXTRACTION_PROMPT },
          {
            inline_data: {
              mime_type: mime,
              data: base64Data,
            },
          },
        ],
      },
    ],
    generationConfig: {
      response_mime_type: 'application/json',
      temperature: 0.1,
      thinkingConfig: {
        thinkingBudget: 0,
      },
    },
  };

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  let lastError = '';
  const MAX_RETRIES = 3;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errText = await response.text();
        lastError = `Gemini API (${model}) error ${response.status}: ${errText}`;

        // Retry on temporary demand spikes or rate limits
        if ((response.status === 503 || response.status === 429) && attempt < MAX_RETRIES) {
          console.warn(`[Vision AI] ${model} returned ${response.status} (attempt ${attempt}/${MAX_RETRIES}). Retrying in ${attempt * 1200}ms...`);
          await new Promise((r) => setTimeout(r, attempt * 1200));
          continue;
        }

        return { success: false, error: lastError };
      }

      const result = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };

      const candidateParts = result.candidates?.[0]?.content?.parts || [];
      const candidateText = candidateParts.map((p) => p.text || '').join('').trim();

      if (!candidateText) {
        lastError = `Gemini (${model}) returned an empty response.`;
        continue;
      }

      // Clean potential markdown blocks if present
      const cleaned = candidateText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      const parsed = JSON.parse(cleaned) as ChartModelInput;

      // Sanitize numeric y-values in points
      if (Array.isArray(parsed.series)) {
        for (const s of parsed.series) {
          if (Array.isArray(s.points)) {
            for (const pt of s.points) {
              if (typeof pt.y === 'string') {
                const cleanedStr = (pt.y as string).replace(/[^0-9.-]/g, '');
                const num = parseFloat(cleanedStr);
                pt.y = Number.isFinite(num) ? num : 0;
              }
            }
          }
        }
      }

      // Validate using AuraGraph core domain validation
      try {
        parseChartModel(parsed);
      } catch (valErr: unknown) {
        return {
          success: false,
          error: `Extracted data failed AuraGraph validation: ${valErr instanceof Error ? valErr.message : String(valErr)}`,
        };
      }

      return {
        success: true,
        data: parsed,
      };
    } catch (err: unknown) {
      lastError = `Chart vision extraction failed (${model}): ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  return {
    success: false,
    error: lastError || 'Vision AI extraction failed on all attempted models.',
  };
}
