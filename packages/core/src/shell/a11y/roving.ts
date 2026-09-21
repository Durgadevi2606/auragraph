/**
 * @module shell/a11y/roving
 * Roving tabindex and focus manager (AG-REV-001 §C-2, ADR-003).
 *
 * CRITICAL INVARIANT:
 * Exactly ONE element in the chart widget has tabindex="0" at any given time.
 * Point-to-point movement updates tabindex and calls .focus(), which drives
 * the screen reader's virtual cursor natively without touching live regions.
 */

export interface PointLocation {
  seriesIndex: number;
  pointIndex: number;
}

export class RovingTabindexManager {
  private chartContainer: HTMLElement;
  private pointElements: HTMLElement[][];
  private currentSeries = 0;
  private currentPoint = 0;
  private isFocusInPoints = false;

  constructor(chartContainer: HTMLElement, pointElements: HTMLElement[][]) {
    this.chartContainer = chartContainer;
    this.pointElements = pointElements;
    this.initTabindices();
  }

  /**
   * Initialize tabindices across container and all point elements.
   * Container starts with tabindex="0", all point elements with tabindex="-1".
   */
  private initTabindices(): void {
    this.chartContainer.tabIndex = 0;
    for (let s = 0; s < this.pointElements.length; s++) {
      const series = this.pointElements[s];
      if (!series) continue;
      for (let p = 0; p < series.length; p++) {
        const el = series[p];
        if (el) {
          el.tabIndex = -1;
        }
      }
    }
  }

  /**
   * Get the current active coordinates.
   */
  getActiveCoords(): PointLocation {
    return {
      seriesIndex: this.currentSeries,
      pointIndex: this.currentPoint,
    };
  }

  /**
   * Get the currently active element (the one with tabindex="0").
   */
  getActiveElement(): HTMLElement | null {
    if (this.isFocusInPoints) {
      const series = this.pointElements[this.currentSeries];
      return series?.[this.currentPoint] ?? null;
    }
    return this.chartContainer;
  }

  /**
   * Focus a specific data point.
   * Updates roving tabindex so strictly one element has tabindex="0".
   * Calls .focus() on the target point element to drive screen-reader speech.
   */
  focusPoint(seriesIndex: number, pointIndex: number): HTMLElement | null {
    const targetSeries = this.pointElements[seriesIndex];
    if (!targetSeries) return null;
    const targetEl = targetSeries[pointIndex];
    if (!targetEl) return null;

    // Previous active element gets tabindex="-1"
    if (this.isFocusInPoints) {
      const prevSeries = this.pointElements[this.currentSeries];
      const prevEl = prevSeries?.[this.currentPoint];
      if (prevEl) {
        prevEl.tabIndex = -1;
      }
    } else {
      // Container loses tabindex="0" while points are navigated
      this.chartContainer.tabIndex = -1;
      this.isFocusInPoints = true;
    }

    // Target element becomes the single tabindex="0"
    targetEl.tabIndex = 0;
    this.currentSeries = seriesIndex;
    this.currentPoint = pointIndex;

    // Focus target element (triggers screen-reader announcement)
    targetEl.focus();
    return targetEl;
  }

  /**
   * Return focus to the parent chart container widget (e.g. on Escape or blur).
   */
  focusContainer(): void {
    if (this.isFocusInPoints) {
      const activeSeries = this.pointElements[this.currentSeries];
      const activeEl = activeSeries?.[this.currentPoint];
      if (activeEl) {
        activeEl.tabIndex = -1;
      }
      this.isFocusInPoints = false;
    }
    this.chartContainer.tabIndex = 0;
    this.chartContainer.focus();
  }

  /**
   * Update internal point element references (e.g. when series changes or model updates).
   */
  updateElements(newElements: HTMLElement[][]): void {
    this.pointElements = newElements;
    this.currentSeries = 0;
    this.currentPoint = 0;
    this.initTabindices();
  }
}
