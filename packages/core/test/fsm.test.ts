import { describe, expect, it } from 'vitest';
import {
  createCursor,
  createTierMachine,
  jumpBackward,
  jumpForward,
  moveNext,
  moveNextSeries,
  movePrev,
  movePrevSeries,
  moveToEnd,
  moveToPoint,
  moveToStart,
  soloSeries,
  transitionTier,
  type TierEvent,
} from '../src/domain/fsm';
import type { Tier } from '../src/domain/model/types';

describe('AG-20: Domain FSM & Cursor', () => {
  // ── Cursor Navigation ──
  describe('CursorState', () => {
    it('initializes at point 0 and series 0', () => {
      const cursor = createCursor(2, 50);
      expect(cursor.seriesIndex).toBe(0);
      expect(cursor.pointIndex).toBe(0);
      expect(cursor.totalSeries).toBe(2);
      expect(cursor.totalPoints).toBe(50);
    });

    it('moves to next and previous points without wrapping', () => {
      let cursor = createCursor(1, 5);

      // Start is at 0
      const prevRes = movePrev(cursor);
      expect(prevRes.cursor.pointIndex).toBe(0);
      expect(prevRes.changed).toBe(false);
      expect(prevRes.isAtStart).toBe(true);

      // Move forward
      const nextRes1 = moveNext(cursor);
      expect(nextRes1.cursor.pointIndex).toBe(1);
      expect(nextRes1.changed).toBe(true);
      expect(nextRes1.isAtStart).toBe(false);

      cursor = nextRes1.cursor;
      // Move to end (point 4)
      const endRes = moveToEnd(cursor);
      expect(endRes.cursor.pointIndex).toBe(4);
      expect(endRes.isAtEnd).toBe(true);

      // Attempting to move past end should not wrap
      const pastEndRes = moveNext(endRes.cursor);
      expect(pastEndRes.cursor.pointIndex).toBe(4);
      expect(pastEndRes.changed).toBe(false);
      expect(pastEndRes.isAtEnd).toBe(true);
    });

    it('jumps forward and backward by 10% (Shift + Arrow)', () => {
      const cursor = createCursor(1, 100);

      // From 0, jump forward 10% -> 10
      const jump1 = jumpForward(cursor, 0.1);
      expect(jump1.cursor.pointIndex).toBe(10);

      // Jump forward another 10% -> 20
      const jump2 = jumpForward(jump1.cursor, 0.1);
      expect(jump2.cursor.pointIndex).toBe(20);

      // Jump backward 10% -> 10
      const jumpBack = jumpBackward(jump2.cursor, 0.1);
      expect(jumpBack.cursor.pointIndex).toBe(10);
    });

    it('moves between series without wrapping', () => {
      let cursor = createCursor(3, 10);
      expect(cursor.seriesIndex).toBe(0);

      // Down arrow -> series 1
      const nextSeries = moveNextSeries(cursor);
      expect(nextSeries.cursor.seriesIndex).toBe(1);

      // Down arrow -> series 2
      const lastSeries = moveNextSeries(nextSeries.cursor);
      expect(lastSeries.cursor.seriesIndex).toBe(2);

      // Down arrow past end -> stays at 2
      const pastEndSeries = moveNextSeries(lastSeries.cursor);
      expect(pastEndSeries.cursor.seriesIndex).toBe(2);
      expect(pastEndSeries.changed).toBe(false);

      // Up arrow -> series 1
      const prevSeries = movePrevSeries(pastEndSeries.cursor);
      expect(prevSeries.cursor.seriesIndex).toBe(1);
    });

    it('solos specific series directly (1–9 keys)', () => {
      const cursor = createCursor(4, 20);
      const solo2 = soloSeries(cursor, 2);
      expect(solo2.cursor.seriesIndex).toBe(2);

      // Clamps out of bounds
      const soloOver = soloSeries(cursor, 10);
      expect(soloOver.cursor.seriesIndex).toBe(3);
    });

    it('moves directly to specific point (landmark jump)', () => {
      const cursor = createCursor(1, 50);
      const jumped = moveToPoint(cursor, 35);
      expect(jumped.cursor.pointIndex).toBe(35);
    });
  });

  // ── Tier State Machine ──
  describe('TierMachine', () => {
    it('initializes in Tier 0 with ready status', () => {
      const machine = createTierMachine();
      expect(machine.currentTier).toBe(0);
      expect(machine.status).toBe('ready');
    });

    it('transitions to Tier 1 Overview on Space and toggles pause', () => {
      let machine = createTierMachine(0, 'ready');

      // Space -> Tier 1 playing
      machine = transitionTier(machine, { type: 'TRIGGER_OVERVIEW' });
      expect(machine.currentTier).toBe(1);
      expect(machine.status).toBe('playing');

      // Space again -> Tier 1 paused
      machine = transitionTier(machine, { type: 'TRIGGER_OVERVIEW' });
      expect(machine.currentTier).toBe(1);
      expect(machine.status).toBe('paused');

      // Space again -> Tier 1 playing
      machine = transitionTier(machine, { type: 'TRIGGER_OVERVIEW' });
      expect(machine.currentTier).toBe(1);
      expect(machine.status).toBe('playing');
    });

    it('Escape exits to silence from ANY state (AG-SDS-003 §2, WCAG 1.4.2 / 2.1.2)', () => {
      const allTiers: Tier[] = [0, 1, 2, 3, 4];
      const statuses = ['ready', 'playing', 'paused', 'error'] as const;

      for (const tier of allTiers) {
        for (const status of statuses) {
          const state = { currentTier: tier, status };
          const result = transitionTier(state, { type: 'ESCAPE' });

          expect(result.status).toBe('ready');
          expect(result.currentTier).toBe(tier);
        }
      }
    });

    it('supports direct one-keystroke transitions between any pair of tiers', () => {
      const transitions: { event: TierEvent; expectedTier: Tier }[] = [
        { event: { type: 'TRIGGER_OVERVIEW' }, expectedTier: 1 },
        { event: { type: 'TRIGGER_LANDMARKS' }, expectedTier: 2 },
        { event: { type: 'TRIGGER_POINT_INSPECTOR' }, expectedTier: 3 },
        { event: { type: 'TRIGGER_PREAMBLE' }, expectedTier: 0 },
        { event: { type: 'TRIGGER_COMPARE' }, expectedTier: 4 },
      ];

      for (const fromTier of [0, 1, 2, 3, 4] as Tier[]) {
        for (const { event, expectedTier } of transitions) {
          const startState = { currentTier: fromTier, status: 'ready' as const };
          const nextState = transitionTier(startState, event);

          expect(nextState.currentTier).toBe(expectedTier);
          expect(nextState.status).toBe('playing');
        }
      }
    });

    it('returns to ready status on PLAYBACK_ENDED', () => {
      const state = { currentTier: 1 as Tier, status: 'playing' as const };
      const next = transitionTier(state, { type: 'PLAYBACK_ENDED' });
      expect(next.status).toBe('ready');
      expect(next.currentTier).toBe(1);
    });
  });
});
