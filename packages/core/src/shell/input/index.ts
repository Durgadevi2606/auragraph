/**
 * @module shell/input
 * Keyboard and touch input handlers.
 * IMPURE — listens to DOM events.
 *
 * Conflict policy (AG-SDS-003 §6):
 * AuraGraph handles a key ONLY when focus is inside the widget,
 * and calls preventDefault() ONLY for keys it actually consumed,
 * so host-page and screen-reader shortcuts are never swallowed.
 *
 * Single-letter shortcuts are disabled while any text input has focus
 * (WCAG 2.1.4 Character Key Shortcuts).
 */

export { bindKeyboardController } from './keyboard.js';
export type { KeyboardActions } from './keyboard.js';

export { bindTouchController } from './touch.js';
export type { TouchHandlers, TouchOptions, TouchControllerHandle } from './touch.js';
