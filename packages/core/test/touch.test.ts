// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { bindTouchController } from '../src/shell/input/touch.js';

describe('AG-62: Touch Gestures Controller (FR-NAV-09)', () => {
  let container: HTMLElement;
  let handlers: {
    onNext: ReturnType<typeof vi.fn>;
    onPrev: ReturnType<typeof vi.fn>;
    onNextSeries: ReturnType<typeof vi.fn>;
    onPrevSeries: ReturnType<typeof vi.fn>;
    onTwoFingerTap: ReturnType<typeof vi.fn>;
    onDoubleTap: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);

    handlers = {
      onNext: vi.fn(),
      onPrev: vi.fn(),
      onNextSeries: vi.fn(),
      onPrevSeries: vi.fn(),
      onTwoFingerTap: vi.fn(),
      onDoubleTap: vi.fn(),
    };
  });

  function simulateTouch(
    type: string,
    touches: Array<{ clientX: number; clientY: number }>,
    changedTouches?: Array<{ clientX: number; clientY: number }>,
  ) {
    const ev = new CustomEvent(type, { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'touches', { value: touches });
    Object.defineProperty(ev, 'changedTouches', { value: changedTouches ?? touches });
    container.dispatchEvent(ev);
  }

  it('detects swipe left as next point step (AG-REV-001 §C-2, FR-NAV-09)', () => {
    const handle = bindTouchController(container, handlers);

    simulateTouch('touchstart', [{ clientX: 200, clientY: 100 }]);
    simulateTouch('touchend', [], [{ clientX: 100, clientY: 100 }]); // dx = -100

    expect(handlers.onNext).toHaveBeenCalledTimes(1);
    expect(handlers.onPrev).not.toHaveBeenCalled();

    handle.detach();
  });

  it('detects swipe right as previous point step', () => {
    const handle = bindTouchController(container, handlers);

    simulateTouch('touchstart', [{ clientX: 100, clientY: 100 }]);
    simulateTouch('touchend', [], [{ clientX: 200, clientY: 100 }]); // dx = +100

    expect(handlers.onPrev).toHaveBeenCalledTimes(1);
    expect(handlers.onNext).not.toHaveBeenCalled();

    handle.detach();
  });

  it('detects vertical swipes for series navigation', () => {
    const handle = bindTouchController(container, handlers);

    // Swipe up (dy < 0) -> prev series
    simulateTouch('touchstart', [{ clientX: 100, clientY: 200 }]);
    simulateTouch('touchend', [], [{ clientX: 100, clientY: 100 }]);
    expect(handlers.onPrevSeries).toHaveBeenCalledTimes(1);

    // Swipe down (dy > 0) -> next series
    simulateTouch('touchstart', [{ clientX: 100, clientY: 100 }]);
    simulateTouch('touchend', [], [{ clientX: 100, clientY: 200 }]);
    expect(handlers.onNextSeries).toHaveBeenCalledTimes(1);

    handle.detach();
  });

  it('detects two-finger tap for overview playback', () => {
    const handle = bindTouchController(container, handlers);

    simulateTouch('touchstart', [
      { clientX: 100, clientY: 100 },
      { clientX: 120, clientY: 100 },
    ]);
    simulateTouch('touchend', [], [{ clientX: 100, clientY: 100 }]);

    expect(handlers.onTwoFingerTap).toHaveBeenCalledTimes(1);

    handle.detach();
  });

  it('ignores micro movements below threshold (prevents accidental triggers)', () => {
    const handle = bindTouchController(container, handlers, { swipeThresholdPx: 40 });

    simulateTouch('touchstart', [{ clientX: 100, clientY: 100 }]);
    simulateTouch('touchend', [], [{ clientX: 110, clientY: 105 }]); // dx=10, dy=5 (<40)

    expect(handlers.onNext).not.toHaveBeenCalled();
    expect(handlers.onPrev).not.toHaveBeenCalled();

    handle.detach();
  });

  it('handles non-cancelable events without throwing or calling preventDefault (BUG-4)', () => {
    const handle = bindTouchController(container, handlers);

    const ev = new CustomEvent('touchstart', { bubbles: true, cancelable: false });
    Object.defineProperty(ev, 'touches', { value: [{ clientX: 100, clientY: 100 }] });
    const preventSpy = vi.spyOn(ev, 'preventDefault');

    expect(() => container.dispatchEvent(ev)).not.toThrow();
    expect(preventSpy).not.toHaveBeenCalled();

    handle.detach();
  });
});
