/**
 * @module domain/model
 * Chart model types, schema validation, and sanitization.
 * This is the security boundary for untrusted host data.
 */
export * from './types.js';
export { parseChartModel } from './validate.js';
export type { ParseResult } from './validate.js';
export {
  sanitizeString,
  sanitizeTitle,
  sanitizeLabel,
  coerceY,
  coerceX,
  findPollutionKey,
  MAX_TITLE_LENGTH,
  MAX_LABEL_LENGTH,
  MAX_POINTS,
  MAX_SERIES_CONCURRENT,
} from './sanitize.js';
