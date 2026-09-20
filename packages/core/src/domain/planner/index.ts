/**
 * @module domain/planner
 * Builds a SonificationPlan from a ChartModel, tier, and preferences.
 * PURE — no Web Audio objects. Deterministic given inputs.
 *
 * This is the single most valuable testability decision in the system.
 * Because a plan is plain data, the entire sonification can be asserted
 * in a unit test without ever producing sound.
 */

export * from './plan';
