# ADR-003: Focus-driven announcement over live regions

**Status:** Accepted  
**Date:** 2026-09-20

## Context

The whitepaper proposed `aria-live="assertive"` on every data point during navigation. This produces 60 interruptions across 60 points — stuttering, unintelligible fragments that are hostile to screen reader users.

## Decision

Data point announcements use focus-driven roving tabindex. Each point is a real focusable DOM node with its own accessible name. The screen reader announces via its normal, reliable focus path.

Live regions are used ONLY for: mode changes, boundary events, errors, and the Tier 2 digest — using `polite`, never `assertive`, except for genuine interruptions (playback stopped, extraction failed).

## Consequences

- Requires careful roving tabindex implementation
- Focus management must be precise and tested across all screen readers
- Announcement order is reliable and non-interruptive
