/**
 * Vitest configuration for @auragraph/core
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/index.ts'], // barrel exports
      thresholds: {
        // Per AG-QA-012 §3.1
        // domain/mapping: 100%, domain/model: 100%, overall core: >= 85%
        lines: 85,
        functions: 85,
        branches: 85,
        statements: 85,
      },
    },
  },
});
