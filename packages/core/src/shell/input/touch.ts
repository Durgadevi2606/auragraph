/**
 * @module shell/input/touch
 * Accessible discrete touch gestures controller (AG-62, FR-NAV-09).
 *
 * MOBILE 3-TIER GESTURE MAP:
 * ─────────────────────────────────────────────
 * Swipe Left/Right     → Step to next/prev point (Tier 3 inspector)
 * Swipe Up/Down        → Switch between series
 * Single Tap           → (tracked for double-tap)
 * Double Tap           → Tier 1: Toggle Play/Pause Overview
 * Two-Finger Tap       → Tier 1: Play Overview
 * Three-Finger Tap     → Tier 2: Shape & Landmark Digest
 * Long Press (500ms)   → Tier 3: Detailed Coordinate Summary
 * Swipe Left then Right (flick-back) → Stop all audio
 * ─────────────────────────────────────────────
 *
 * Rules (AG-REV-001 §C-2, FR-NAV-09):
 * - Swipe to step (left/right for point, up/down for series).
 * - Two-finger tap to trigger overview playback.
 * - Three-finger tap for shape digest.
 * - Long press for detailed description.
 * - Double-tap to toggle overview / pause.
 * - NO tracing or dragging required — discrete targets only.
 */

export interface TouchHandlers {
  onNext: () => void;
  onPrev: () => void;
  onNextSeries: () => void;
  onPrevSeries: () => void;
  onTwoFingerTap: () => void;
  onDoubleTap?: (() => void) | undefined;
  onThreeFingerTap?: (() => void) | undefined;
  onLongPress?: (() => void) | undefined;
  onStop?: (() => void) | undefined;
}

export interface TouchOptions {
  swipeThresholdPx?: number | undefined; // default 30px
  tapTimeoutMs?: number | undefined; // default 300ms
  longPressMs?: number | undefined; // default 500ms
}

export interface TouchControllerHandle {
  detach: () => void;
}

export function bindTouchController(
  container: HTMLElement,
  handlers: TouchHandlers,
  options?: TouchOptions,
): TouchControllerHandle {
  const threshold = options?.swipeThresholdPx ?? 30;
  const tapTimeout = options?.tapTimeoutMs ?? 300;
  const longPressDelay = options?.longPressMs ?? 500;

  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let touchCount = 0;
  let lastTapTime = 0;
  let longPressTimer: ReturnType<typeof setTimeout> | null = null;
  let longPressFired = false;

  const clearLongPress = () => {
    if (longPressTimer !== null) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };

  const onTouchStart = (e: TouchEvent) => {
    touchCount = e.touches.length;
    longPressFired = false;

    if (touchCount >= 1) {
      const first = e.touches[0]!;
      startX = first.clientX;
      startY = first.clientY;
      startTime = Date.now();

      // Set up long press detection (single finger only)
      clearLongPress();
      if (touchCount === 1 && handlers.onLongPress) {
        longPressTimer = setTimeout(() => {
          longPressFired = true;
          handlers.onLongPress?.();
          // Vibrate for haptic feedback if available
          if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(50);
          }
        }, longPressDelay);
      }
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    // Cancel long press if finger moves beyond threshold
    if (longPressTimer !== null) {
      const touch = e.touches[0];
      if (touch) {
        const dx = Math.abs(touch.clientX - startX);
        const dy = Math.abs(touch.clientY - startY);
        if (dx > threshold * 0.5 || dy > threshold * 0.5) {
          clearLongPress();
        }
      }
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    clearLongPress();

    // If long press already fired, don't process tap/swipe
    if (longPressFired) {
      longPressFired = false;
      return;
    }

    const elapsed = Date.now() - startTime;
    const changed = e.changedTouches[0];
    if (!changed) return;

    const dx = changed.clientX - startX;
    const dy = changed.clientY - startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    // Three-finger tap → Tier 2: Shape Digest
    if (touchCount === 3 && elapsed < tapTimeout && absX < threshold && absY < threshold) {
      if (e.cancelable) e.preventDefault();
      handlers.onThreeFingerTap?.();
      return;
    }

    // Two-finger tap → Tier 1: Overview playback
    if (touchCount === 2 && elapsed < tapTimeout && absX < threshold && absY < threshold) {
      if (e.cancelable) e.preventDefault();
      handlers.onTwoFingerTap();
      return;
    }

    if (touchCount === 1) {
      if (absX >= threshold || absY >= threshold) {
        // Discrete Swipe gesture
        if (e.cancelable) e.preventDefault();
        if (absX > absY) {
          if (dx < 0) {
            // Swipe Left -> next point
            handlers.onNext();
          } else {
            // Swipe Right -> previous point
            handlers.onPrev();
          }
        } else {
          if (dy < 0) {
            // Swipe Up -> previous series
            handlers.onPrevSeries();
          } else {
            // Swipe Down -> next series
            handlers.onNextSeries();
          }
        }
      } else if (elapsed < tapTimeout) {
        // Single tap or double tap
        const now = Date.now();
        if (now - lastTapTime < tapTimeout) {
          // Double tap → Toggle overview / pause
          if (e.cancelable) e.preventDefault();
          handlers.onDoubleTap?.();
          lastTapTime = 0;
        } else {
          lastTapTime = now;
        }
      }
    }
  };

  const onTouchCancel = () => {
    clearLongPress();
    touchCount = 0;
    longPressFired = false;
  };

  container.addEventListener('touchstart', onTouchStart, { passive: false });
  container.addEventListener('touchmove', onTouchMove, { passive: true });
  container.addEventListener('touchend', onTouchEnd, { passive: false });
  container.addEventListener('touchcancel', onTouchCancel, { passive: true });

  return {
    detach: () => {
      clearLongPress();
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('touchcancel', onTouchCancel);
    },
  };
}
