/**
 * @module shell/a11y
 * Accessibility DOM layer: roving tabindex, live regions, data table.
 * IMPURE — mutates the DOM.
 *
 * Architecture decisions (AG-SAD-007 §5.3, ADR-004):
 * - Controls use Shadow DOM (no CSS leakage)
 * - Data points use Light DOM (SR support across shadow boundaries
 *   is inconsistent; correctness beats encapsulation)
 * - Data table in Light DOM, hidden until toggled
 *
 * NON-NEGOTIABLE (AG-REV-001 §C-2):
 * Per-point announcements are FOCUS-DRIVEN, not live regions.
 * aria-live="assertive" is ONLY for stop/error/boundary events.
 *
 * NON-NEGOTIABLE (AG-REV-001 §C-3):
 * Chart container uses role="application" with
 * aria-roledescription="interactive sonified chart"
 * so arrow keys pass through NVDA/JAWS browse mode.
 * Escape ALWAYS exits (WCAG 2.1.2 No Keyboard Trap).
 */

// Placeholder — implemented in AG-15..AG-18
export {};
