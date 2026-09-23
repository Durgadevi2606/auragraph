import { defineConfig } from 'tsup';
import fs from 'node:fs';
import path from 'node:path';

export default defineConfig({
  entry: {
    content: 'src/content.ts',
    popup: 'src/popup.ts',
    background: 'src/background.ts',
  },
  format: ['iife'],
  outExtension() {
    return { js: '.js' };
  },
  outDir: 'dist',
  clean: true,
  target: 'es2020',
  platform: 'browser',
  noExternal: [
    '@auragraph/core',
    '@auragraph/ui',
    '@auragraph/adapter-chartjs',
    '@auragraph/adapter-echarts',
    '@auragraph/adapter-highcharts',
    '@auragraph/adapter-plotly',
    '@auragraph/adapter-svg',
    '@auragraph/adapter-table',
  ],
  onSuccess: async () => {
    const publicDir = path.resolve('public');
    const distDir = path.resolve('dist');
    if (fs.existsSync(publicDir)) {
      fs.cpSync(publicDir, distDir, { recursive: true });
    }
  },
});
