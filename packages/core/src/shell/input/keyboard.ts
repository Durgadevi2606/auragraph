/**
 * @module shell/input/keyboard
 * Keyboard controller with strict conflict policy (AG-19, AG-SDS-003 §6).
 *
 * CONFLICT POLICY (WCAG 2.1.2, 2.1.4):
 * 1. Only handles keys when focus is inside the widget container.
 * 2. Calls preventDefault() ONLY on keys actually consumed.
 * 3. Single-letter shortcuts are disabled while any text input has focus.
 * 4. Escape ALWAYS stops audio and never creates a keyboard trap.
 *
 * 3-TIER SHORTCUT MAP:
 * Space     → Tier 1: Play/Pause Pure-Sound Overview
 * S         → Tier 2: Shape & Landmark Voice Digest
 * D         → Tier 3: Detailed Coordinate Summary (peak, min, coords)
 * ←/→       → Step to prev/next point (Tier 3 inspector)
 * ↑/↓       → Switch series
 * L         → Next landmark
 * Shift+L   → Previous landmark
 * Home/End  → First/last point
 * X         → Speak context preamble
 * T         → Toggle data table
 * Escape    → Stop all audio
 * +/-       → Speed up/down
 * ?         → Help
 * 1-9       → Solo series
 * 0         → All series
 */

export interface KeyboardActions {
  onPlayOverviewToggle: () => void;
  onStop: () => void;
  onNextPoint: () => void;
  onPrevPoint: () => void;
  onJumpForward: () => void;
  onJumpBackward: () => void;
  onFirstPoint: () => void;
  onLastPoint: () => void;
  onNextSeries: () => void;
  onPrevSeries: () => void;
  onNextLandmark: () => void;
  onPrevLandmark: () => void;
  onSoloSeries: (seriesIndex: number) => void;
  onAllSeries: () => void;
  onPlayDigest: () => void;
  onSpeakContext: () => void;
  onToggleTable: () => void;
  onDescribe: () => void;
  onSpeedUp?: (() => void) | undefined;
  onSpeedDown?: (() => void) | undefined;
  onHelp?: (() => void) | undefined;
}

function isTextInputFocused(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tagName = target.tagName.toUpperCase();
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  return target.isContentEditable;
}

/**
 * Bind keyboard controller to a root container element.
 * Returns an unbind cleanup function.
 */
export function bindKeyboardController(
  container: HTMLElement,
  actions: KeyboardActions,
): () => void {
  const handler = (event: KeyboardEvent): void => {
    // 1. Conflict rule: Only handle if target is inside the container
    if (!container.contains(event.target as Node)) {
      return;
    }

    // 2. Character Key Shortcuts (WCAG 2.1.4):
    // Disable single-letter/number/symbol shortcuts if a text input is focused
    const textInputActive = isTextInputFocused(event.target);

    const key = event.key;
    const shift = event.shiftKey;
    const ctrl = event.ctrlKey;
    const alt = event.altKey;
    const meta = event.metaKey;

    // Do not interfere with standard modifier combinations like Ctrl+C, Alt+Tab, etc.
    if (ctrl || alt || meta) {
      return;
    }

    let consumed = false;

    switch (key) {
      case ' ':
        if (!textInputActive) {
          actions.onPlayOverviewToggle();
          consumed = true;
        }
        break;

      case 'Escape':
        actions.onStop();
        consumed = true;
        break;

      case 'ArrowLeft':
        if (shift) {
          actions.onJumpBackward();
        } else {
          actions.onPrevPoint();
        }
        consumed = true;
        break;

      case 'ArrowRight':
        if (shift) {
          actions.onJumpForward();
        } else {
          actions.onNextPoint();
        }
        consumed = true;
        break;

      case 'ArrowUp':
        actions.onPrevSeries();
        consumed = true;
        break;

      case 'ArrowDown':
        actions.onNextSeries();
        consumed = true;
        break;

      case 'Home':
        actions.onFirstPoint();
        consumed = true;
        break;

      case 'End':
        actions.onLastPoint();
        consumed = true;
        break;

      case 'PageUp':
        actions.onPrevLandmark();
        consumed = true;
        break;

      case 'PageDown':
        actions.onNextLandmark();
        consumed = true;
        break;

      default:
        // Single character shortcuts
        if (!textInputActive) {
          const lower = key.toLowerCase();
          if (key >= '1' && key <= '9') {
            const seriesNum = parseInt(key, 10) - 1; // 0-based
            actions.onSoloSeries(seriesNum);
            consumed = true;
          } else if (key === '0') {
            actions.onAllSeries();
            consumed = true;
          } else if (lower === 's' || lower === 'l') {
            // S & L = Tier 2: Shape & Landmark Voice Digest
            actions.onPlayDigest();
            consumed = true;
          } else if (lower === 'x') {
            actions.onSpeakContext();
            consumed = true;
          } else if (lower === 't') {
            actions.onToggleTable();
            consumed = true;
          } else if (lower === 'd') {
            // D = Tier 3: Detailed Coordinate Inspector
            actions.onDescribe();
            consumed = true;
          } else if (key === '+' || key === '=') {
            actions.onSpeedUp?.();
            consumed = true;
          } else if (key === '-' || key === '_') {
            actions.onSpeedDown?.();
            consumed = true;
          } else if (key === '?') {
            actions.onHelp?.();
            consumed = true;
          }
        }
        break;
    }

    if (consumed) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  container.addEventListener('keydown', handler);

  return () => {
    container.removeEventListener('keydown', handler);
  };
}

