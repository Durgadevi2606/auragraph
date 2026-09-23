/**
 * @module shell/input/touch
 * Accessible discrete touch gestures controller (AG-62, FR-NAV-09).
 *
 * Rules (AG-REV-001 §C-2, FR-NAV-09):
 * - Swipe to step (left/right for point, up/down for series).
 * - Two-finger tap to trigger overview playback.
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
}

export interface TouchOptions {
  swipeThresholdPx?: number | undefined; // default 30px
  tapTimeoutMs?: number | undefined; // default 300ms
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

  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let touchCount = 0;
  let lastTapTime = 0;

  const onTouchStart = (e: TouchEvent) => {
    touchCount = e.touches.length;
    if (touchCount >= 1) {
      const first = e.touches[0]!;
      startX = first.clientX;
      startY = first.clientY;
      startTime = Date.now();
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    const elapsed = Date.now() - startTime;
    const changed = e.changedTouches[0];
    if (!changed) return;

    const dx = changed.clientX - startX;
    const dy = changed.clientY - startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (touchCount === 2 && elapsed < tapTimeout && absX < threshold && absY < threshold) {
      // Two-finger tap -> Overview playback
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
    touchCount = 0;
  };

  container.addEventListener('touchstart', onTouchStart, { passive: false });
  container.addEventListener('touchend', onTouchEnd, { passive: false });
  container.addEventListener('touchcancel', onTouchCancel, { passive: true });

  return {
    detach: () => {
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('touchcancel', onTouchCancel);
    },
  };
}
