/**
 * @module domain/fsm/cursor
 * Point and series cursor state management per AG-SDS-003 §6.
 * PURE — no browser globals.
 */

export interface CursorState {
  readonly seriesIndex: number;
  readonly pointIndex: number;
  readonly totalSeries: number;
  readonly totalPoints: number;
}

export interface MoveResult {
  readonly cursor: CursorState;
  readonly changed: boolean;
  readonly isAtStart: boolean;
  readonly isAtEnd: boolean;
}

/**
 * Creates initial cursor state positioned at first series and first point.
 */
export function createCursor(
  totalSeries: number,
  totalPoints: number,
  initialSeries: number = 0,
  initialPoint: number = 0
): CursorState {
  const sCount = Math.max(1, totalSeries);
  const pCount = Math.max(1, totalPoints);

  return {
    seriesIndex: Math.max(0, Math.min(sCount - 1, initialSeries)),
    pointIndex: Math.max(0, Math.min(pCount - 1, initialPoint)),
    totalSeries: sCount,
    totalPoints: pCount,
  };
}

/**
 * Moves cursor to the next point (Right Arrow).
 * No wrap-around per AG-SDS-003 §6: hitting boundary triggers boundary announcement/earcon.
 */
export function moveNext(cursor: CursorState): MoveResult {
  const nextIdx = Math.min(cursor.totalPoints - 1, cursor.pointIndex + 1);
  const changed = nextIdx !== cursor.pointIndex;

  return {
    cursor: { ...cursor, pointIndex: nextIdx },
    changed,
    isAtStart: nextIdx === 0,
    isAtEnd: nextIdx === cursor.totalPoints - 1,
  };
}

/**
 * Moves cursor to the previous point (Left Arrow).
 * No wrap-around.
 */
export function movePrev(cursor: CursorState): MoveResult {
  const prevIdx = Math.max(0, cursor.pointIndex - 1);
  const changed = prevIdx !== cursor.pointIndex;

  return {
    cursor: { ...cursor, pointIndex: prevIdx },
    changed,
    isAtStart: prevIdx === 0,
    isAtEnd: prevIdx === cursor.totalPoints - 1,
  };
}

/**
 * Jumps forward by a percentage of the series (Shift + Right Arrow, default 10%).
 */
export function jumpForward(
  cursor: CursorState,
  fraction: number = 0.1
): MoveResult {
  const step = Math.max(1, Math.round(cursor.totalPoints * fraction));
  const targetIdx = Math.min(cursor.totalPoints - 1, cursor.pointIndex + step);
  const changed = targetIdx !== cursor.pointIndex;

  return {
    cursor: { ...cursor, pointIndex: targetIdx },
    changed,
    isAtStart: targetIdx === 0,
    isAtEnd: targetIdx === cursor.totalPoints - 1,
  };
}

/**
 * Jumps backward by a percentage of the series (Shift + Left Arrow, default 10%).
 */
export function jumpBackward(
  cursor: CursorState,
  fraction: number = 0.1
): MoveResult {
  const step = Math.max(1, Math.round(cursor.totalPoints * fraction));
  const targetIdx = Math.max(0, cursor.pointIndex - step);
  const changed = targetIdx !== cursor.pointIndex;

  return {
    cursor: { ...cursor, pointIndex: targetIdx },
    changed,
    isAtStart: targetIdx === 0,
    isAtEnd: targetIdx === cursor.totalPoints - 1,
  };
}

/**
 * Jumps to first point of the series (Home key).
 */
export function moveToStart(cursor: CursorState): MoveResult {
  const changed = cursor.pointIndex !== 0;
  return {
    cursor: { ...cursor, pointIndex: 0 },
    changed,
    isAtStart: true,
    isAtEnd: cursor.totalPoints === 1,
  };
}

/**
 * Jumps to last point of the series (End key).
 */
export function moveToEnd(cursor: CursorState): MoveResult {
  const lastIdx = cursor.totalPoints - 1;
  const changed = cursor.pointIndex !== lastIdx;
  return {
    cursor: { ...cursor, pointIndex: lastIdx },
    changed,
    isAtStart: lastIdx === 0,
    isAtEnd: true,
  };
}

/**
 * Moves to next series (Down Arrow).
 */
export function moveNextSeries(cursor: CursorState): MoveResult {
  const nextSeries = Math.min(cursor.totalSeries - 1, cursor.seriesIndex + 1);
  const changed = nextSeries !== cursor.seriesIndex;

  return {
    cursor: { ...cursor, seriesIndex: nextSeries },
    changed,
    isAtStart: cursor.pointIndex === 0,
    isAtEnd: cursor.pointIndex === cursor.totalPoints - 1,
  };
}

/**
 * Moves to previous series (Up Arrow).
 */
export function movePrevSeries(cursor: CursorState): MoveResult {
  const prevSeries = Math.max(0, cursor.seriesIndex - 1);
  const changed = prevSeries !== cursor.seriesIndex;

  return {
    cursor: { ...cursor, seriesIndex: prevSeries },
    changed,
    isAtStart: cursor.pointIndex === 0,
    isAtEnd: cursor.pointIndex === cursor.totalPoints - 1,
  };
}

/**
 * Switches directly to series N (keys 1–9).
 */
export function soloSeries(cursor: CursorState, seriesIndex: number): MoveResult {
  const targetSeries = Math.max(0, Math.min(cursor.totalSeries - 1, seriesIndex));
  const changed = targetSeries !== cursor.seriesIndex;

  return {
    cursor: { ...cursor, seriesIndex: targetSeries },
    changed,
    isAtStart: cursor.pointIndex === 0,
    isAtEnd: cursor.pointIndex === cursor.totalPoints - 1,
  };
}

/**
 * Moves directly to a specific point index (e.g. from landmark jump).
 */
export function moveToPoint(cursor: CursorState, pointIndex: number): MoveResult {
  const targetPoint = Math.max(0, Math.min(cursor.totalPoints - 1, pointIndex));
  const changed = targetPoint !== cursor.pointIndex;

  return {
    cursor: { ...cursor, pointIndex: targetPoint },
    changed,
    isAtStart: targetPoint === 0,
    isAtEnd: targetPoint === cursor.totalPoints - 1,
  };
}
