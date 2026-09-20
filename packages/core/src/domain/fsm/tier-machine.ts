/**
 * @module domain/fsm/tier-machine
 * Tier exploration finite state machine per AG-SDS-003 §2 and AG-DFD-006 §4.
 * PURE — no browser globals.
 *
 * State machine rule: tiers are modes, not a wizard.
 * Any tier is reachable from any other in one keystroke.
 * Escape exits to silence from anywhere.
 */

import type { InstanceStatus, Tier } from '../model/types';

export interface TierMachineState {
  readonly currentTier: Tier;
  readonly status: InstanceStatus;
}

export type TierEvent =
  | { type: 'ENTER_WIDGET' }
  | { type: 'TRIGGER_OVERVIEW' } // Space
  | { type: 'TRIGGER_LANDMARKS' } // L
  | { type: 'TRIGGER_POINT_INSPECTOR' } // Arrow keys, Home, End
  | { type: 'TRIGGER_PREAMBLE' } // X
  | { type: 'TRIGGER_COMPARE' } // C
  | { type: 'ESCAPE' } // Escape — stop all audio
  | { type: 'PLAYBACK_ENDED' }
  | { type: 'ERROR'; message?: string };

export function createTierMachine(
  initialTier: Tier = 0,
  initialStatus: InstanceStatus = 'ready'
): TierMachineState {
  return {
    currentTier: initialTier,
    status: initialStatus,
  };
}

/**
 * Pure transition function for the Tier state machine.
 *
 * Guaranteed invariants (AG-SDS-003 §2, WCAG 1.4.2 / 2.1.2):
 * - Escape always halts playback and returns to silence from ANY state
 * - Space toggles play/pause when in Tier 1
 * - Direct transition from any tier to any other tier in a single event
 */
export function transitionTier(
  state: TierMachineState,
  event: TierEvent
): TierMachineState {
  switch (event.type) {
    case 'ESCAPE':
      // Escape exits to silence from anywhere (AG-SDS-003 §2 & §6)
      return {
        ...state,
        status: 'ready',
      };

    case 'TRIGGER_OVERVIEW':
      if (state.currentTier === 1) {
        // In Tier 1: Space toggles between playing and paused
        const nextStatus: InstanceStatus =
          state.status === 'playing' ? 'paused' : 'playing';
        return {
          currentTier: 1,
          status: nextStatus,
        };
      }
      return {
        currentTier: 1,
        status: 'playing',
      };

    case 'TRIGGER_LANDMARKS':
      return {
        currentTier: 2,
        status: 'playing',
      };

    case 'TRIGGER_POINT_INSPECTOR':
      return {
        currentTier: 3,
        status: 'playing',
      };

    case 'TRIGGER_PREAMBLE':
      return {
        currentTier: 0,
        status: 'playing',
      };

    case 'TRIGGER_COMPARE':
      return {
        currentTier: 4,
        status: 'playing',
      };

    case 'PLAYBACK_ENDED':
      return {
        ...state,
        status: 'ready',
      };

    case 'ENTER_WIDGET':
      return {
        currentTier: 0,
        status: 'ready',
      };

    case 'ERROR':
      return {
        ...state,
        status: 'error',
      };
  }
}
