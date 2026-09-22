#!/usr/bin/env node
/**
 * @file scripts/generate-sri.js
 * Generates Subresource Integrity (SRI) hashes (SHA-384 and SHA-512) for all CDN distributables (AG-72).
 *
 * Output:
 * - cdn/sri-hashes.json
 * - docs/cdn-usage.md
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CDN_DIR = join(ROOT, 'cdn');
const DOCS_DIR = join(ROOT, 'docs');

const DIST_TARGETS = [
  {
    name: '@auragraph/core',
    path: 'packages/core/dist/index.global.js',
    cdnPath: 'https://cdn.jsdelivr.net/npm/@auragraph/core@0.0.1/dist/index.global.js',
    globalVar: 'AuraGraph',
  },
  {
    name: '@auragraph/ui',
    path: 'packages/ui/dist/index.global.js',
    cdnPath: 'https://cdn.jsdelivr.net/npm/@auragraph/ui@0.0.1/dist/index.global.js',
    globalVar: 'AuraGraphUI',
  },
  {
    name: '@auragraph/adapter-chartjs',
    path: 'packages/adapter-chartjs/dist/index.global.js',
    cdnPath: 'https://cdn.jsdelivr.net/npm/@auragraph/adapter-chartjs@0.0.1/dist/index.global.js',
    globalVar: 'AuraGraphAdapterChartJS',
  },
  {
    name: '@auragraph/adapter-highcharts',
    path: 'packages/adapter-highcharts/dist/index.global.js',
    cdnPath: 'https://cdn.jsdelivr.net/npm/@auragraph/adapter-highcharts@0.0.1/dist/index.global.js',
    globalVar: 'AuraGraphAdapterHighcharts',
  },
  {
    name: '@auragraph/adapter-echarts',
    path: 'packages/adapter-echarts/dist/index.global.js',
    cdnPath: 'https://cdn.jsdelivr.net/npm/@auragraph/adapter-echarts@0.0.1/dist/index.global.js',
    globalVar: 'AuraGraphAdapterECharts',
  },
  {
    name: '@auragraph/adapter-plotly',
    path: 'packages/adapter-plotly/dist/index.global.js',
    cdnPath: 'https://cdn.jsdelivr.net/npm/@auragraph/adapter-plotly@0.0.1/dist/index.global.js',
    globalVar: 'AuraGraphAdapterPlotly',
  },
  {
    name: '@auragraph/adapter-table',
    path: 'packages/adapter-table/dist/index.global.js',
    cdnPath: 'https://cdn.jsdelivr.net/npm/@auragraph/adapter-table@0.0.1/dist/index.global.js',
    globalVar: 'AuraGraphAdapterTable',
  },
  {
    name: '@auragraph/adapter-svg',
    path: 'packages/adapter-svg/dist/index.global.js',
    cdnPath: 'https://cdn.jsdelivr.net/npm/@auragraph/adapter-svg@0.0.1/dist/index.global.js',
    globalVar: 'AuraGraphAdapterSVG',
  },
];

function generateSriHash(content, algorithm = 'sha384') {
  const hash = createHash(algorithm).update(content).digest('base64');
  return `${algorithm}-${hash}`;
}

function run() {
  if (!existsSync(CDN_DIR)) mkdirSync(CDN_DIR, { recursive: true });
  if (!existsSync(DOCS_DIR)) mkdirSync(DOCS_DIR, { recursive: true });

  const registry = {
    generatedAt: new Date().toISOString(),
    version: '0.0.1',
    packages: {},
  };

  let markdownDoc = `# AuraGraph CDN Distribution & SRI Reference (AG-72)

This document contains official CDN links and **Subresource Integrity (SRI)** hashes for AuraGraph distribution bundles.

Use these tags to embed AuraGraph without a build step while guaranteeing tamper-proof execution.

## Quick Start (Core + UI)

\`\`\`html
<!-- AuraGraph Core -->
<script
  src="https://cdn.jsdelivr.net/npm/@auragraph/core@0.0.1/dist/index.global.js"
  crossorigin="anonymous"
  integrity="{{CORE_SRI}}">
</script>

<!-- AuraGraph Accessible UI (Optional) -->
<script
  src="https://cdn.jsdelivr.net/npm/@auragraph/ui@0.0.1/dist/index.global.js"
  crossorigin="anonymous"
  integrity="{{UI_SRI}}">
</script>
\`\`\`

---

## Complete Distributable Hashes

| Package | CDN URL | Global Var | SRI Hash (SHA-384) |
|---|---|---|---|
`;

  let coreSri = '';
  let uiSri = '';

  for (const target of DIST_TARGETS) {
    const fullPath = join(ROOT, target.path);
    if (!existsSync(fullPath)) {
      console.warn(`Warning: Target not found at ${target.path}`);
      continue;
    }

    const content = readFileSync(fullPath);
    const sha384 = generateSriHash(content, 'sha384');
    const sha512 = generateSriHash(content, 'sha512');
    const scriptTag = `<script src="${target.cdnPath}" integrity="${sha384}" crossorigin="anonymous"></script>`;

    registry.packages[target.name] = {
      file: target.path,
      cdnUrl: target.cdnPath,
      globalVariable: target.globalVar,
      sha384,
      sha512,
      scriptTag,
    };

    markdownDoc += `| \`${target.name}\` | [Link](${target.cdnPath}) | \`${target.globalVar}\` | \`${sha384}\` |\n`;

    if (target.name === '@auragraph/core') coreSri = sha384;
    if (target.name === '@auragraph/ui') uiSri = sha384;
  }

  markdownDoc = markdownDoc.replace('{{CORE_SRI}}', coreSri).replace('{{UI_SRI}}', uiSri);

  const jsonOut = join(CDN_DIR, 'sri-hashes.json');
  writeFileSync(jsonOut, JSON.stringify(registry, null, 2), 'utf-8');
  console.log(`✅ Generated SRI manifest: ${jsonOut}`);

  const mdOut = join(DOCS_DIR, 'cdn-usage.md');
  writeFileSync(mdOut, markdownDoc, 'utf-8');
  console.log(`✅ Generated CDN documentation: ${mdOut}`);
}

run();
