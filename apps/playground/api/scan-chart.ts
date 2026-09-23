/**
 * Vercel Serverless Function for AuraGraph Stage 1 (Path B) Vision AI Fallback.
 * Endpoint: POST /api/scan-chart
 */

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

export const config = {
  maxDuration: 60,
};

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      service: 'AuraGraph Vision AI Serverless Endpoint',
      status: 'online',
      pipeline: 'Stage 1 (Path B) Vision AI Fallback',
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      success: false,
      error: 'GEMINI_API_KEY is not configured on Vercel. Please add it to Environment Variables.',
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    let base64Data = body?.imageBase64;
    let mime = body?.mimeType || 'image/png';

    if (!base64Data && body?.imageUrl) {
      const imgRes = await fetch(body.imageUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 AuraGraph-Vercel/1.0' },
      });
      if (!imgRes.ok) {
        return res.status(422).json({
          success: false,
          error: `Failed to fetch image from URL: ${imgRes.status} ${imgRes.statusText}`,
        });
      }
      const buffer = await imgRes.arrayBuffer();
      base64Data = Buffer.from(buffer).toString('base64');
      const ct = imgRes.headers.get('content-type');
      if (ct) mime = ct.split(';')[0] || mime;
    }

    if (!base64Data) {
      return res.status(400).json({
        success: false,
        error: 'No image data provided. Provide imageBase64 or imageUrl.',
      });
    }

    if (base64Data.includes(',')) {
      const parts = base64Data.split(',');
      base64Data = parts[1] || base64Data;
      const match = parts[0]?.match(/:(.*?);/);
      if (match?.[1]) mime = match[1];
    }

    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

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

    let response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    // Retry once on demand spikes
    if (response.status === 503 || response.status === 429) {
      await new Promise((r) => setTimeout(r, 1500));
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
    }

    if (!response.ok) {
      const errText = await response.text();
      return res.status(422).json({
        success: false,
        error: `Gemini API error (${response.status}): ${errText}`,
      });
    }

    const result = (await response.json()) as any;
    const candidateParts = result.candidates?.[0]?.content?.parts || [];
    const candidateText = candidateParts.map((p: any) => p.text || '').join('').trim();

    if (!candidateText) {
      return res.status(422).json({
        success: false,
        error: 'Gemini returned an empty response.',
      });
    }

    const cleaned = candidateText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const parsed = JSON.parse(cleaned);

    // Sanitize numeric values
    if (Array.isArray(parsed.series)) {
      for (const s of parsed.series) {
        if (Array.isArray(s.points)) {
          for (const pt of s.points) {
            if (typeof pt.y === 'string') {
              const cleanedStr = pt.y.replace(/[^0-9.-]/g, '');
              const num = parseFloat(cleanedStr);
              pt.y = Number.isFinite(num) ? num : 0;
            }
          }
        }
      }
    }

    return res.status(200).json({
      success: true,
      data: parsed,
    });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      error: `Serverless extraction failed: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
}
