/**
 * @module shell/a11y/regions
 * Live region policy implementation (AG-REV-001 §C-2, AG-SDS-003 §7.3).
 *
 * NON-NEGOTIABLE:
 * - aria-live="assertive" is ONLY for stop/error/boundary events.
 * - Point-to-point navigation MUST NEVER write to the assertive live region!
 * - Debounce coalesces rapid announcements (faster than 120ms) so SR is not flooded.
 */

export interface LiveRegionOptions {
  debounceMs?: number | undefined;
}

export class LiveRegionController {
  private politeEl: HTMLElement;
  private assertiveEl: HTMLElement;
  private debounceMs: number;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingPoliteMessage: string | null = null;
  private lastPoliteTime = 0;

  constructor(
    politeEl: HTMLElement,
    assertiveEl: HTMLElement,
    options?: LiveRegionOptions
  ) {
    this.politeEl = politeEl;
    this.assertiveEl = assertiveEl;
    this.debounceMs = options?.debounceMs ?? 120;
  }

  /**
   * Announce via polite live region.
   * Used for Tier transitions, landmark digests, mode changes, and contextual preambles.
   * Debounces when rapid calls occur (< debounceMs).
   */
  announcePolite(message: string, immediate = false): void {
    const now = Date.now();
    const timeSinceLast = now - this.lastPoliteTime;

    if (immediate || timeSinceLast >= this.debounceMs) {
      if (this.debounceTimer !== null) {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
      }
      this.pendingPoliteMessage = null;
      this.lastPoliteTime = now;
      this.writeText(this.politeEl, message);
    } else {
      // Coalesce into pending message
      this.pendingPoliteMessage = message;
      if (this.debounceTimer === null) {
        this.debounceTimer = setTimeout(() => {
          this.debounceTimer = null;
          if (this.pendingPoliteMessage !== null) {
            this.lastPoliteTime = Date.now();
            this.writeText(this.politeEl, this.pendingPoliteMessage);
            this.pendingPoliteMessage = null;
          }
        }, this.debounceMs - timeSinceLast);
      }
    }
  }

  /**
   * Announce via assertive live region.
   * STRICTLY RESTRICTED TO:
   * - Stop events (e.g. "Playback stopped")
   * - Error events (e.g. "Data failed validation")
   * - Boundary events (e.g. "Start of data", "End of data")
   *
   * Point navigation NEVER calls this!
   */
  announceAssertive(message: string): void {
    // Assertive messages are critical and never debounced
    this.writeText(this.assertiveEl, message);
  }

  /**
   * Clear both live regions.
   */
  clear(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.pendingPoliteMessage = null;
    this.politeEl.textContent = '';
    this.assertiveEl.textContent = '';
  }

  /**
   * Destroy controller and clean up timers.
   */
  destroy(): void {
    this.clear();
  }

  /**
   * Safely write text to live region element, ensuring screen readers detect the change.
   */
  private writeText(el: HTMLElement, text: string): void {
    // Setting textContent triggers screen reader mutation observers
    el.textContent = text;
  }
}
