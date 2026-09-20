/**
 * @module domain/model/sanitize
 * String sanitization utilities for untrusted host data.
 *
 * NON-NEGOTIABLE (AG-DFD-006 §6):
 * - All strings via textContent only, never innerHTML
 * - Strip control characters
 * - Truncate to length caps (title 200, label 100)
 * - No __proto__, constructor, prototype keys (prototype-pollution guard)
 *
 * This module is the first line of defense for data entering AuraGraph
 * from third-party pages. Every string that reaches the domain model
 * passes through these functions.
 */

/**
 * Maximum length for chart titles (AG-DFD-006 §6).
 */
export const MAX_TITLE_LENGTH = 200;

/**
 * Maximum length for labels (series names, axis labels, data labels).
 */
export const MAX_LABEL_LENGTH = 100;

/**
 * Maximum number of data points per series before rejection.
 * Above this threshold, AG-E003 is thrown with a suggestion
 * to decimate server-side.
 */
export const MAX_POINTS = 50_000;

/**
 * Maximum number of series before solo-only mode is forced.
 */
export const MAX_SERIES_CONCURRENT = 6;

/**
 * Object keys that indicate prototype pollution attacks (NFR-SEC-03).
 */
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Unicode control character regex.
 * Strips C0 (U+0000–U+001F, except tab/lf/cr), C1 (U+0080–U+009F),
 * and Bidi override characters that could reorder displayed text.
 */
const CONTROL_CHARS_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/**
 * Sanitize a string for safe use in the domain model.
 * Simulates textContent extraction: strips control chars,
 * normalizes whitespace, and truncates to the given max length.
 *
 * @param input - The raw string to sanitize
 * @param maxLength - Maximum allowed length
 * @returns Sanitized string, possibly truncated
 */
export function sanitizeString(input: unknown, maxLength: number): string {
  if (input === null || input === undefined) {
    return '';
  }

  // Coerce to string — equivalent to what textContent does
  const raw = String(input);

  // Strip control characters
  const stripped = raw.replace(CONTROL_CHARS_RE, '');

  // Normalize internal whitespace (collapse runs of whitespace to single space)
  const normalized = stripped.replace(/\s+/g, ' ').trim();

  // Truncate to max length
  if (normalized.length > maxLength) {
    return normalized.slice(0, maxLength);
  }

  return normalized;
}

/**
 * Sanitize a title string (max 200 chars).
 */
export function sanitizeTitle(input: unknown): string {
  return sanitizeString(input, MAX_TITLE_LENGTH);
}

/**
 * Sanitize a label string (max 100 chars).
 */
export function sanitizeLabel(input: unknown): string {
  return sanitizeString(input, MAX_LABEL_LENGTH);
}

/**
 * Check if an object contains prototype-pollution keys.
 * Returns the offending key name, or null if clean.
 *
 * This is checked recursively on every object entering the system.
 * If found, the ENTIRE payload is rejected — we do not attempt to
 * strip the key, because partial sanitization of a hostile payload
 * is a false sense of security.
 */
export function findPollutionKey(obj: unknown): string | null {
  if (obj === null || obj === undefined || typeof obj !== 'object') {
    return null;
  }

  // Arrays: check each element
  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findPollutionKey(item);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }

  // Objects: check keys, then recurse into values.
  // We use a combination of Object.keys AND in-operator to catch __proto__.
  // Object.keys() won't show __proto__ because JS absorbs it as prototype
  // assignment, but `'__proto__' in obj` or getOwnPropertyNames detects it
  // on parsed JSON. We also directly check for these specific keys.
  const record = obj as Record<string, unknown>;

  // Direct dangerous-key check (handles both regular and prototype-absorbed cases)
  for (const dangerousKey of DANGEROUS_KEYS) {
    if (Object.prototype.hasOwnProperty.call(record, dangerousKey)) {
      return dangerousKey;
    }
  }

  // Recurse into values
  for (const key of Object.keys(record)) {
    const found = findPollutionKey(record[key]);
    if (found !== null) {
      return found;
    }
  }

  return null;
}

/**
 * Coerce a y-value to `number | null` (IR-1).
 *
 * INTEGRITY RULE IR-1 (AG-DFD-006 §4):
 * y is either a finite number or null.
 * NaN, Infinity, -Infinity, and non-numeric types are converted to null.
 * A NaN reaching AudioParam.setValueAtTime() throws or silently mutes.
 *
 * @returns The value as a finite number, or null if it cannot be coerced
 */
export function coerceY(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'number') {
    if (Number.isFinite(value)) {
      return value;
    }
    // NaN, Infinity, -Infinity → null
    return null;
  }

  if (typeof value === 'string') {
    // Edge case: Number('') === 0 and Number(' ') === 0 in JS.
    // An empty or whitespace-only string is NOT a real zero — it's missing data.
    const trimmed = value.trim();
    if (trimmed === '') {
      return null;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
    return null;
  }

  // All other types (objects, arrays, booleans, symbols, etc.) → null
  return null;
}

/**
 * Coerce an x-value to `number | string | Date`.
 * X values are more permissive — they can be categories (strings),
 * numeric positions, or dates.
 */
export function coerceX(value: unknown): number | string | Date {
  if (value instanceof Date) {
    if (Number.isFinite(value.getTime())) {
      return value;
    }
    // Invalid date → string representation
    return 'Invalid Date';
  }

  if (typeof value === 'number') {
    if (Number.isFinite(value)) {
      return value;
    }
    return String(value);
  }

  if (typeof value === 'string') {
    return sanitizeLabel(value);
  }

  // Fallback: coerce to string
  return sanitizeLabel(value);
}
