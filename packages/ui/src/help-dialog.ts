/**
 * @module ui/help-dialog
 * Accessible Keyboard Shortcuts Help Dialog.
 * Complies with WCAG 2.1.2 (No Keyboard Trap) and WCAG 2.4.3 (Focus Order).
 */

export function showHelpDialog(
  container: HTMLElement | ShadowRoot,
  returnFocusEl?: HTMLElement | null,
): void {
  // Remove any existing dialog
  const existing = container.querySelector('.ag-help-backdrop');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.className = 'ag-dialog-backdrop ag-help-backdrop';
  backdrop.setAttribute('role', 'presentation');

  backdrop.innerHTML = /* html */ `
    <div
      class="ag-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ag-help-title"
      tabindex="-1"
    >
      <div class="ag-dialog-header">
        <h2 id="ag-help-title" class="ag-dialog-title">Keyboard Shortcuts</h2>
        <button type="button" class="ag-btn ag-btn-icon ag-close-btn" aria-label="Close shortcuts dialog">
          ✕
        </button>
      </div>

      <div class="ag-dialog-body">
        <table class="ag-shortcuts-table">
          <thead>
            <tr>
              <th scope="col">Key</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><kbd class="ag-kbd">Space</kbd></td>
              <td>Play or Pause continuous overview</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">Escape</kbd></td>
              <td>Instant silence (&le; 100ms) / Exit mode</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">←</kbd> / <kbd class="ag-kbd">→</kbd></td>
              <td>Step to previous / next data point</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">Shift + ←</kbd> / <kbd class="ag-kbd">→</kbd></td>
              <td>Jump 10% backward / forward</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">Home</kbd> / <kbd class="ag-kbd">End</kbd></td>
              <td>Jump to first / last data point</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">↑</kbd> / <kbd class="ag-kbd">↓</kbd></td>
              <td>Switch between data series</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">1</kbd> – <kbd class="ag-kbd">9</kbd></td>
              <td>Solo series 1 through 9</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">0</kbd></td>
              <td>Unsolo — show and hear all series</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">L</kbd> / <kbd class="ag-kbd">Shift + L</kbd></td>
              <td>Jump to next / previous landmark (peak, trough)</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">X</kbd></td>
              <td>Repeat context preamble and summary</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">T</kbd></td>
              <td>Toggle accessible HTML data table</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">+</kbd> / <kbd class="ag-kbd">-</kbd></td>
              <td>Increase / decrease playback speed</td>
            </tr>
            <tr>
              <td><kbd class="ag-kbd">?</kbd></td>
              <td>Open this keyboard shortcuts help dialog</td>
            </tr>
          </tbody>
        </table>

        <h3 style="margin-top: 1.5rem; margin-bottom: 0.5rem; font-size: 1rem; color: #fff;">Touch Gestures</h3>
        <table class="ag-shortcuts-table">
          <thead>
            <tr>
              <th scope="col">Gesture</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Swipe Left / Right</td>
              <td>Step to next / previous data point</td>
            </tr>
            <tr>
              <td>Swipe Up / Down</td>
              <td>Switch previous / next data series</td>
            </tr>
            <tr>
              <td>Two-Finger Tap</td>
              <td>Play continuous audio overview</td>
            </tr>
            <tr>
              <td>Double Tap</td>
              <td>Toggle play / pause overview</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="ag-dialog-footer">
        <button type="button" class="ag-btn ag-btn-primary ag-done-btn">
          Got it
        </button>
      </div>
    </div>
  `;

  container.appendChild(backdrop);

  const dialog = backdrop.querySelector<HTMLElement>('.ag-dialog');
  const closeBtn = backdrop.querySelector<HTMLButtonElement>('.ag-close-btn');
  const doneBtn = backdrop.querySelector<HTMLButtonElement>('.ag-done-btn');

  function closeDialog(): void {
    document.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    returnFocusEl?.focus();
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeDialog();
      return;
    }

    // Focus trap
    if (e.key === 'Tab') {
      const focusable = backdrop.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey) {
        if (
          document.activeElement === first ||
          (container.contains(document.activeElement as Node) &&
            (container as ShadowRoot).activeElement === first)
        ) {
          last?.focus();
          e.preventDefault();
        }
      } else {
        if (
          document.activeElement === last ||
          (container.contains(document.activeElement as Node) &&
            (container as ShadowRoot).activeElement === last)
        ) {
          first?.focus();
          e.preventDefault();
        }
      }
    }
  }

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      closeDialog();
    }
  });

  closeBtn?.addEventListener('click', closeDialog);
  doneBtn?.addEventListener('click', closeDialog);
  document.addEventListener('keydown', onKeyDown);

  // Set initial focus
  closeBtn?.focus();
}
