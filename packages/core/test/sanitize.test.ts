/**
 * @file Tests for the sanitization module (AG-4).
 * These verify every rule from AG-DFD-006 §6.
 */
import { describe, it, expect } from 'vitest';
import {
  sanitizeString,
  sanitizeTitle,
  sanitizeLabel,
  coerceY,
  coerceX,
  findPollutionKey,
  MAX_TITLE_LENGTH,
  MAX_LABEL_LENGTH,
} from '../src/domain/model/sanitize.js';

describe('AG-4: Sanitization', () => {
  describe('sanitizeString', () => {
    it('passes through clean strings', () => {
      expect(sanitizeString('Hello World', 100)).toBe('Hello World');
    });

    it('coerces null/undefined to empty string', () => {
      expect(sanitizeString(null, 100)).toBe('');
      expect(sanitizeString(undefined, 100)).toBe('');
    });

    it('coerces numbers to strings', () => {
      expect(sanitizeString(42, 100)).toBe('42');
      expect(sanitizeString(3.14, 100)).toBe('3.14');
    });

    it('strips control characters', () => {
      expect(sanitizeString('hello\x00world', 100)).toBe('helloworld');
      expect(sanitizeString('a\x01b\x02c', 100)).toBe('abc');
      expect(sanitizeString('tab\there', 100)).toBe('tab here'); // tab → space
    });

    it('strips bidi override characters', () => {
      // U+202E (right-to-left override) can reorder displayed text
      expect(sanitizeString('hello\u202Eworld', 100)).toBe('helloworld');
      expect(sanitizeString('\u200Etest\u200F', 100)).toBe('test');
    });

    it('normalizes whitespace', () => {
      expect(sanitizeString('  hello   world  ', 100)).toBe('hello world');
      expect(sanitizeString('\n\t  spaces  \n', 100)).toBe('spaces');
    });

    it('truncates to max length', () => {
      const long = 'a'.repeat(300);
      expect(sanitizeString(long, 100)).toBe('a'.repeat(100));
      expect(sanitizeString(long, 200)).toBe('a'.repeat(200));
    });
  });

  describe('sanitizeTitle', () => {
    it('caps at 200 chars', () => {
      const long = 'x'.repeat(250);
      const result = sanitizeTitle(long);
      expect(result.length).toBe(MAX_TITLE_LENGTH);
      expect(MAX_TITLE_LENGTH).toBe(200);
    });
  });

  describe('sanitizeLabel', () => {
    it('caps at 100 chars', () => {
      const long = 'y'.repeat(150);
      const result = sanitizeLabel(long);
      expect(result.length).toBe(MAX_LABEL_LENGTH);
      expect(MAX_LABEL_LENGTH).toBe(100);
    });
  });

  describe('coerceY (IR-1: y is number | null)', () => {
    it('passes through finite numbers', () => {
      expect(coerceY(0)).toBe(0);
      expect(coerceY(42.5)).toBe(42.5);
      expect(coerceY(-100)).toBe(-100);
      expect(coerceY(Number.MAX_SAFE_INTEGER)).toBe(Number.MAX_SAFE_INTEGER);
      expect(coerceY(Number.MIN_SAFE_INTEGER)).toBe(Number.MIN_SAFE_INTEGER);
    });

    it('returns null for null/undefined', () => {
      expect(coerceY(null)).toBeNull();
      expect(coerceY(undefined)).toBeNull();
    });

    it('converts NaN to null — CRITICAL: NaN in AudioParam throws', () => {
      expect(coerceY(NaN)).toBeNull();
    });

    it('converts Infinity to null', () => {
      expect(coerceY(Infinity)).toBeNull();
      expect(coerceY(-Infinity)).toBeNull();
    });

    it('converts numeric strings to numbers', () => {
      expect(coerceY('42')).toBe(42);
      expect(coerceY('3.14')).toBe(3.14);
      expect(coerceY('-7')).toBe(-7);
    });

    it('converts non-numeric strings to null', () => {
      expect(coerceY('hello')).toBeNull();
      expect(coerceY('')).toBeNull();
      expect(coerceY('NaN')).toBeNull();
    });

    it('converts objects/arrays/booleans to null', () => {
      expect(coerceY({})).toBeNull();
      expect(coerceY([])).toBeNull();
      expect(coerceY(true)).toBeNull();
      expect(coerceY(false)).toBeNull();
    });

    it('zero is a valid y value — NOT null', () => {
      // This is critical: zero is a real data point,
      // null is a gap. They are semantically different.
      expect(coerceY(0)).toBe(0);
      expect(coerceY(0)).not.toBeNull();
    });
  });

  describe('coerceX', () => {
    it('passes through finite numbers', () => {
      expect(coerceX(42)).toBe(42);
      expect(coerceX(0)).toBe(0);
    });

    it('passes through strings (as sanitized labels)', () => {
      expect(coerceX('January')).toBe('January');
    });

    it('passes through valid Dates', () => {
      const date = new Date('2024-01-15');
      const result = coerceX(date);
      expect(result).toBeInstanceOf(Date);
    });

    it('handles non-finite numbers as strings', () => {
      expect(typeof coerceX(NaN)).toBe('string');
      expect(typeof coerceX(Infinity)).toBe('string');
    });
  });

  describe('findPollutionKey (NFR-SEC-03)', () => {
    it('returns null for clean objects', () => {
      expect(findPollutionKey({ title: 'test', series: [] })).toBeNull();
    });

    it('returns null for non-objects', () => {
      expect(findPollutionKey(null)).toBeNull();
      expect(findPollutionKey(undefined)).toBeNull();
      expect(findPollutionKey(42)).toBeNull();
      expect(findPollutionKey('string')).toBeNull();
    });

    it('detects __proto__ at top level', () => {
      // In JS object literals, __proto__ is absorbed by the engine.
      // The real attack vector is JSON.parse, which creates a regular own property.
      const malicious = JSON.parse('{"__proto__": {"polluted": true}}');
      expect(findPollutionKey(malicious)).toBe('__proto__');
    });

    it('detects constructor at top level', () => {
      expect(findPollutionKey({ constructor: { prototype: {} } })).toBe('constructor');
    });

    it('detects prototype at top level', () => {
      expect(findPollutionKey({ prototype: {} })).toBe('prototype');
    });

    it('detects dangerous keys in nested objects', () => {
      // Real attack: JSON with __proto__ nested in a data payload
      const nested = JSON.parse(
        '{"series": [{"points": [{"x": "Jan", "y": 42, "__proto__": {"polluted": true}}]}]}',
      );
      expect(findPollutionKey(nested)).toBe('__proto__');
    });

    it('detects dangerous keys in arrays', () => {
      const malicious = JSON.parse('[{"__proto__": {}}]');
      expect(findPollutionKey(malicious)).toBe('__proto__');
    });
  });
});
