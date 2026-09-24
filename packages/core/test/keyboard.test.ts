// @vitest-environment happy-dom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { bindKeyboardController, type KeyboardActions } from '../src/shell/input/index.js';

describe('Keyboard Controller (AG-19)', () => {
  let container: HTMLElement;
  let actions: KeyboardActions;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);

    actions = {
      onPlayOverviewToggle: vi.fn(),
      onStop: vi.fn(),
      onNextPoint: vi.fn(),
      onPrevPoint: vi.fn(),
      onJumpForward: vi.fn(),
      onJumpBackward: vi.fn(),
      onFirstPoint: vi.fn(),
      onLastPoint: vi.fn(),
      onNextSeries: vi.fn(),
      onPrevSeries: vi.fn(),
      onNextLandmark: vi.fn(),
      onPrevLandmark: vi.fn(),
      onSoloSeries: vi.fn(),
      onAllSeries: vi.fn(),
      onPlayDigest: vi.fn(),
      onSpeakContext: vi.fn(),
      onToggleTable: vi.fn(),
      onDescribe: vi.fn(),
      onSpeedUp: vi.fn(),
      onSpeedDown: vi.fn(),
      onHelp: vi.fn(),
    };

    return () => {
      container.remove();
    };
  });

  function fireKey(target: HTMLElement, key: string, options: Partial<KeyboardEventInit> = {}) {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...options,
    });
    const defaultPreventedBefore = event.defaultPrevented;
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it('dispatches navigation and playback keys with preventDefault', () => {
    const unbind = bindKeyboardController(container, actions);

    const preventedSpace = fireKey(container, ' ');
    expect(actions.onPlayOverviewToggle).toHaveBeenCalledTimes(1);
    expect(preventedSpace).toBe(true);

    const preventedEsc = fireKey(container, 'Escape');
    expect(actions.onStop).toHaveBeenCalledTimes(1);
    expect(preventedEsc).toBe(true);

    fireKey(container, 'ArrowRight');
    expect(actions.onNextPoint).toHaveBeenCalledTimes(1);

    fireKey(container, 'ArrowLeft');
    expect(actions.onPrevPoint).toHaveBeenCalledTimes(1);

    fireKey(container, 'ArrowRight', { shiftKey: true });
    expect(actions.onJumpForward).toHaveBeenCalledTimes(1);

    fireKey(container, 'ArrowLeft', { shiftKey: true });
    expect(actions.onJumpBackward).toHaveBeenCalledTimes(1);

    fireKey(container, 'Home');
    expect(actions.onFirstPoint).toHaveBeenCalledTimes(1);

    fireKey(container, 'End');
    expect(actions.onLastPoint).toHaveBeenCalledTimes(1);

    fireKey(container, 'ArrowUp');
    expect(actions.onPrevSeries).toHaveBeenCalledTimes(1);

    fireKey(container, 'ArrowDown');
    expect(actions.onNextSeries).toHaveBeenCalledTimes(1);

    fireKey(container, 'PageUp');
    expect(actions.onPrevLandmark).toHaveBeenCalledTimes(1);

    fireKey(container, 'PageDown');
    expect(actions.onNextLandmark).toHaveBeenCalledTimes(1);

    unbind();
  });

  it('dispatches single-character action shortcuts', () => {
    const unbind = bindKeyboardController(container, actions);

    fireKey(container, 's');
    expect(actions.onPlayDigest).toHaveBeenCalledTimes(1);

    fireKey(container, 'l');
    expect(actions.onPlayDigest).toHaveBeenCalledTimes(2);

    fireKey(container, 'x');
    expect(actions.onSpeakContext).toHaveBeenCalledTimes(1);

    fireKey(container, 't');
    expect(actions.onToggleTable).toHaveBeenCalledTimes(1);

    fireKey(container, 'd');
    expect(actions.onDescribe).toHaveBeenCalledTimes(1);

    fireKey(container, '1');
    expect(actions.onSoloSeries).toHaveBeenCalledWith(0);

    fireKey(container, '3');
    expect(actions.onSoloSeries).toHaveBeenCalledWith(2);

    fireKey(container, '0');
    expect(actions.onAllSeries).toHaveBeenCalledTimes(1);

    fireKey(container, '+');
    expect(actions.onSpeedUp).toHaveBeenCalledTimes(1);

    fireKey(container, '-');
    expect(actions.onSpeedDown).toHaveBeenCalledTimes(1);

    fireKey(container, '?');
    expect(actions.onHelp).toHaveBeenCalledTimes(1);

    unbind();
  });

  describe('Conflict Policy (AG-SDS-003 §6)', () => {
    it('ignores keydown events originating outside the widget container', () => {
      const outside = document.createElement('div');
      document.body.appendChild(outside);
      const unbind = bindKeyboardController(container, actions);

      const prevented = fireKey(outside, ' ');
      expect(actions.onPlayOverviewToggle).not.toHaveBeenCalled();
      expect(prevented).toBe(false);

      unbind();
      outside.remove();
    });

    it('does not prevent default on unhandled keys (e.g. Tab, F5, Ctrl+R)', () => {
      const unbind = bindKeyboardController(container, actions);

      const preventedTab = fireKey(container, 'Tab');
      expect(preventedTab).toBe(false);

      const preventedCtrlC = fireKey(container, 'c', { ctrlKey: true });
      expect(preventedCtrlC).toBe(false);

      unbind();
    });

    it('disables single-character shortcuts when focus is inside a text input (WCAG 2.1.4)', () => {
      const input = document.createElement('input');
      container.appendChild(input);
      const unbind = bindKeyboardController(container, actions);

      // Space inside input should not trigger overview toggle
      const preventedSpace = fireKey(input, ' ');
      expect(actions.onPlayOverviewToggle).not.toHaveBeenCalled();
      expect(preventedSpace).toBe(false);

      // Letter keys should type into input, not trigger shortcuts
      const preventedS = fireKey(input, 's');
      expect(actions.onPlayDigest).not.toHaveBeenCalled();
      expect(preventedS).toBe(false);

      // Escape should still work to exit
      const preventedEsc = fireKey(input, 'Escape');
      expect(actions.onStop).toHaveBeenCalledTimes(1);
      expect(preventedEsc).toBe(true);

      unbind();
    });
  });
});
