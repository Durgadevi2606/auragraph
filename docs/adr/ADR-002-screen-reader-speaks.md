# ADR-002: Screen reader speaks; we do not (Screen Reader Mode)

**Status:** Accepted  
**Date:** 2026-09-20

## Context

The original whitepaper proposed auto-ducking of screen reader speech by -6 dB. This is impossible — no browser API exists to detect, observe, or attenuate another process's audio output.

## Decision

In Screen Reader Mode (default), AuraGraph emits ZERO synthesized speech. All text is exposed via the accessibility tree (focus changes + polite live regions). The user's screen reader speaks in their voice, at their rate, to their braille display.

## Consequences

- Requires a robust mode-detection heuristic and user override
- Accessibility tree correctness becomes the critical quality attribute
- Braille falls out automatically from correct accessible names
