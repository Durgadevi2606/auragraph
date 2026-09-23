import { defineConfig } from 'vite';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@auragraph/core': path.resolve(__dirname, '../../packages/core/src/index.ts'),
      '@auragraph/ui': path.resolve(__dirname, '../../packages/ui/src/index.ts'),
      '@auragraph/adapter-chartjs': path.resolve(__dirname, '../../packages/adapter-chartjs/src/index.ts'),
    },
  },
  server: {
    port: 3000,
    open: false,
  },
  build: {
    target: 'es2020',
  },
});
