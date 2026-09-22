# ADR-001: Local-first; core has zero network capability

**Status:** Accepted  
**Date:** 2026-09-20

## Context

AuraGraph's principal differentiator is that it can be deployed inside hospitals, banks, and government intranets where sending chart data to a third party is legally prohibited.

## Decision

`@auragraph/core` contains ZERO network code — not disabled, absent. No `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, or `EventSource`. Verified by a CI test that fails the build.

## Consequences

- Cloud features must be separate packages (`@auragraph/remote`)
- The privacy claim is a verifiable build property, not a promise
- A security reviewer can confirm it in 30 seconds
