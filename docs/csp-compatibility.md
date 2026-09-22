# AuraGraph Content Security Policy (CSP) Compatibility (AG-78)

AuraGraph is architected specifically for high-security enterprise, banking, defense, and government environments requiring strict **Content Security Policy (CSP)** enforcement.

---

## Recommended Strict CSP Header

AuraGraph runs without warnings under the following strict header:

```http
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; font-src 'self'; media-src 'none'; object-src 'none';
```

---

## Architectural CSP Guarantees

| Directive | AuraGraph Requirement | Architectural Rationale |
|---|---|---|
| `connect-src` | `'none'` | **Zero Network Calls.** AuraGraph never phones home, uses no telemetry, and requires no external APIs. Verified by automated CI gate `check:egress`. |
| `script-src` | `'self'` (no `unsafe-eval`) | **Zero `eval()` or `new Function()`.** All mathematical pitch quantization, pentatonic snapping, and statistical analysis use pure deterministic TypeScript functions. |
| `media-src` | `'none'` | **Web Audio Mathematical Synthesis.** All tones, timbres, and earcons are synthesized in real-time via Web Audio oscillators, biquad filters, and gain nodes. No `.wav` or `.mp3` files are downloaded. |
| `style-src` | `'self' 'unsafe-inline'` | In-memory Shadow DOM styling for isolated UI components (`@auragraph/ui`). |
| `worker-src` | `'none'` | Audio lookahead scheduler runs on the main thread audio clock (`ctx.currentTime`); no external worker scripts are required. |

---

## Verifying CSP in Automated Tests

Run the dedicated CSP and Egress test gates:

```bash
# Verify no network egress across all packages
pnpm run check:egress

# Verify no eval/Function invocations and strict sanitization
pnpm --filter @auragraph/core test test/csp.test.ts
```
