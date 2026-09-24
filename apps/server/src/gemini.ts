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

const EXTRACTION_PROMPT = `You are a precise data extraction engine for AuraGraph.
Extract this chart image into JSON following this schema:
{
  "title": "Exact title of chart or descriptive summary",
  "type": "bar",
  "xAxis": { "label": "X axis label (or Category/Slice)", "type": "category" },
  "yAxis": { "label": "Y axis label (or Value/Percentage)", "unit": "" },
  "series": [
    {
      "name": "Series name from chart",
      "points": [
        { "x": "Category or X value label", "y": 10 }
      ]
    }
  ]
}

Rules:
1. Identify the exact chart "type": "bar" (for bar graphs or column charts), "pie" (for pie or doughnut charts), "line" (for line graphs), "scatter" (for scatter plots), or "area" (for area charts).
2. Extract ALL visible data points in order from left to right (or clockwise for pie charts).
3. If points represent bars or pie slices, convert them to sequential points with numeric y values (e.g. bar height or slice percentage).
4. For multiple series, create a separate series object for each.
5. Return ONLY raw JSON, with no markdown code blocks or surrounding text.`;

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
  };

  const primaryModel = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
  const modelsToTry = [primaryModel, 'gemini-3.6-flash', 'gemini-flash-latest', 'gemini-3.5-flash'].filter(
    (v, i, a) => a.indexOf(v) === i,
  );

  let lastError = '';

  for (const model of modelsToTry) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const MAX_RETRIES = 2;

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

          if ((response.status === 503 || response.status === 429) && attempt < MAX_RETRIES) {
            console.warn(`[Vision AI] ${model} returned ${response.status} (attempt ${attempt}/${MAX_RETRIES}). Retrying in 1000ms...`);
            await new Promise((r) => setTimeout(r, 1000));
            continue;
          }

          // Move to next fallback model if 503, 404, 429
          break;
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
  }

  return {
    success: false,
    error: lastError || 'Vision AI extraction failed on all attempted models.',
  };
}
