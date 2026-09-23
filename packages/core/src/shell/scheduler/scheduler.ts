/**
 * @module shell/scheduler/scheduler
 * 25 ms lookahead audio scheduler implementing Chris Wilson's "A Tale of Two Clocks"
 * per AG-SAD-007 §5.1 and AG-SDS-003 §4.2.
 *
 * Requirements:
 * - <= 10 ms jitter across browser timer throttling
 * - WCAG 1.4.2 / 2.1.2: Escape stops all audio within 100 ms
 * - Precise sample-accurate Web Audio clock scheduling
 */

import type { AudioEvent, SonificationPlan } from '../../domain/model/types';
import type { AudioBus } from '../audio/bus';
import { realizeEvent, type RealizedEventHandle } from '../audio/realize';

export const SCHEDULER_INTERVAL_MS = 25;
export const SCHEDULER_LOOKAHEAD_MS = 100;

export type SchedulerStatus = 'idle' | 'playing' | 'paused' | 'stopped';

export interface SchedulerCallbacks {
  readonly onEvent?: (event: AudioEvent) => void;
  readonly onProgress?: (elapsedMs: number, totalMs: number) => void;
  readonly onComplete?: () => void;
}

export class LookaheadScheduler {
  private readonly ctx: BaseAudioContext;
  private readonly bus: AudioBus;
  private timerId: ReturnType<typeof setInterval> | null = null;

  private currentPlan: SonificationPlan | null = null;
  private nextEventIndex: number = 0;
  private playbackStartTime: number = 0; // in AudioContext seconds
  private pausedElapsedMs: number = 0;
  private status: SchedulerStatus = 'idle';

  private activeHandles: RealizedEventHandle[] = [];
  private callbacks: SchedulerCallbacks = {};

  constructor(ctx: BaseAudioContext, bus: AudioBus) {
    this.ctx = ctx;
    this.bus = bus;
  }

  public getStatus(): SchedulerStatus {
    return this.status;
  }

  /**
   * Starts playback of a SonificationPlan.
   *
   * @param plan The pure SonificationPlan to realize
   * @param callbacks Event callbacks for UI synchronization
   */
  public start(plan: SonificationPlan, callbacks: SchedulerCallbacks = {}): void {
    this.stop(); // Stop any currently playing audio

    this.currentPlan = plan;
    this.callbacks = callbacks;
    this.nextEventIndex = 0;
    this.pausedElapsedMs = 0;
    this.activeHandles = [];

    // Base AudioContext time for plan startMs = 0
    this.playbackStartTime = this.ctx.currentTime;
    this.status = 'playing';

    // Run first schedule slice immediately
    this.scheduleSlice();

    // Start 25 ms interval
    this.timerId = setInterval(() => {
      this.scheduleSlice();
    }, SCHEDULER_INTERVAL_MS);
  }

  /**
   * Pauses playback. Can be resumed with resume().
   */
  public pause(): void {
    if (this.status !== 'playing' || !this.currentPlan) {
      return;
    }

    this.clearTimer();
    this.pausedElapsedMs = (this.ctx.currentTime - this.playbackStartTime) * 1000;
    this.status = 'paused';

    // Stop active audio voices
    for (const h of this.activeHandles) {
      h.stop();
    }
    this.activeHandles = [];
  }

  /**
   * Resumes playback from paused position.
   */
  public resume(): void {
    if (this.status !== 'paused' || !this.currentPlan) {
      return;
    }

    this.playbackStartTime = this.ctx.currentTime - this.pausedElapsedMs / 1000;
    this.status = 'playing';

    this.scheduleSlice();
    this.timerId = setInterval(() => {
      this.scheduleSlice();
    }, SCHEDULER_INTERVAL_MS);
  }

  /**
   * Immediately halts all audio playback in <= 100 ms (WCAG 1.4.2).
   */
  public stop(): void {
    this.clearTimer();

    // Ramp master volume down to zero in 10 ms to eliminate any abrupt pop
    const now = this.ctx.currentTime;
    try {
      this.bus.nodes.masterGain.gain.cancelScheduledValues(now);
      this.bus.nodes.masterGain.gain.setValueAtTime(this.bus.nodes.masterGain.gain.value, now);
      this.bus.nodes.masterGain.gain.linearRampToValueAtTime(0, now + 0.01);
    } catch {
      // Ignore
    }

    // Stop all active voice/earcon handles
    for (const h of this.activeHandles) {
      try {
        h.stop(now);
      } catch {
        // Ignore
      }
    }
    this.activeHandles = [];

    // Restore user volume after release ramp
    const restoreVolume = this.bus.userVolume;
    setTimeout(() => {
      try {
        this.bus.nodes.masterGain.gain.setValueAtTime(restoreVolume, this.ctx.currentTime);
      } catch {
        // Ignore
      }
    }, 20);

    this.status = 'stopped';
    this.currentPlan = null;
    this.nextEventIndex = 0;
  }

  /**
   * Lookahead slice executed every 25 ms.
   * Schedules events in [currentTime, currentTime + 100ms].
   */
  private scheduleSlice(): void {
    if (this.status !== 'playing' || !this.currentPlan) {
      return;
    }

    const elapsedSec = this.ctx.currentTime - this.playbackStartTime;
    const elapsedMs = Math.max(0, elapsedSec * 1000);
    const windowEndMs = elapsedMs + SCHEDULER_LOOKAHEAD_MS;

    const events = this.currentPlan.events;
    const totalDurationMs = this.currentPlan.totalDurationMs;

    this.callbacks.onProgress?.(elapsedMs, totalDurationMs);

    // Schedule any events falling in the lookahead window
    while (
      this.nextEventIndex < events.length &&
      events[this.nextEventIndex]!.startMs <= windowEndMs
    ) {
      const event = events[this.nextEventIndex]!;
      const handle = realizeEvent(this.ctx, this.bus, event, this.playbackStartTime);
      this.activeHandles.push(handle);
      this.callbacks.onEvent?.(event);
      this.nextEventIndex++;
    }

    // Check if playback has completed
    if (elapsedMs >= totalDurationMs && this.nextEventIndex >= events.length) {
      this.clearTimer();
      this.status = 'idle';
      this.activeHandles = [];
      this.callbacks.onComplete?.();
    }
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
