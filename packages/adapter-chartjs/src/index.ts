/**
 * @auragraph/adapter-chartjs
 * Chart.js data extraction adapter.
 *
 * Adapter contract (AG-API-009 §4.1):
 * 1. detect() is synchronous, cheap, and never throws.
 * 2. extract() returns null rather than throwing when it cannot read the chart.
 * 3. An adapter must NEVER invent or interpolate values.
 *    Unknown is null.
 * 4. Declared confidence must be honest; it drives what the user is told.
 * 5. All strings must come from textContent, never innerHTML.
 */

// Placeholder — implemented in AG-22
export {};
