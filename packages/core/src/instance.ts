/**
 * @module instance
 * Public AuraGraph instance and orchestrator (AG-API-009 §2, §3, §4).
 *
 * Coordinates:
 * - Extraction & Validation (Domain)
 * - Analysis & Planning (Domain)
 * - Accessibility Tree & Roving Tabindex (Shell)
 * - Web Audio Synthesis & Lookahead Scheduler (Shell)
 * - Keyboard Controller & Conflict Policy (Shell)
 */

import type {
  ChartModel,
  ChartModelInput,
  DataPoint,
  Landmark,
  Analysis,
  Provenance,
  Tier,
  Preferences,
  InstanceStatus,
  AudioEvent,
} from './domain/model/types.js';
import { DEFAULT_PREFERENCES } from './domain/model/types.js';
import {
  loadStoredPreferences,
  saveStoredPreferences,
  storedToPreferences,
} from './shell/prefs/index.js';
import { parseChartModel } from './domain/model/validate.js';
import { analyzeModel } from './domain/analysis/index.js';
import { analyzeShape } from './domain/analysis/shape.js';
import { buildPlan } from './domain/planner/plan.js';
import {
  formatPreamble,
  formatShapeDigest,
  formatChartTypeName,
  withArticle,
} from './domain/formatter/announce.js';
import {
  createCursor,
  moveNext,
  movePrev,
  jumpForward,
  jumpBackward,
  moveToStart,
  moveToEnd,
  moveNextSeries,
  movePrevSeries,
  soloSeries as applySoloSeries,
  createTierMachine,
  transitionTier,
  type CursorState,
  type TierMachineState,
} from './domain/fsm/index.js';
import { mountA11yTree, toggleAccessibleTable, type A11yTreeHandle } from './shell/a11y/index.js';
import { bindKeyboardController, bindTouchController, type TouchControllerHandle } from './shell/input/index.js';
import { StandaloneSpeechSynthesizer, SpeechModeManager } from './shell/speech/index.js';
import { valueToMidi, midiToFrequency, getVoiceRegister } from './domain/mapping/index.js';
import {
  AudioBus,
  getAudioContext,
  setupVisibilityListener,
  realizeEvent,
  startReferenceDrone,
  playCalibrationTone,
  type DroneHandle,
  type CalibrationHandle,
} from './shell/audio/index.js';
import { LookaheadScheduler } from './shell/scheduler/index.js';
import { AuraGraphError, ErrorCode } from './errors.js';
import { globalAdapterRegistry, type DataSourceAdapter } from './adapter.js';

export interface AttachOptions {
  data?: ChartModelInput | undefined;
  adapter?: string | undefined;
  audio?:
    | {
        volume?: number | undefined;
        speed?: number | undefined;
        scale?: 'pentatonic' | 'diatonic' | 'chromatic' | undefined;
        referenceDrone?: boolean | undefined;
        monoSafe?: boolean | undefined;
        calmMode?: boolean | undefined;
        multiSeriesMode?: 'solo' | 'interleaved' | 'concurrent' | undefined;
      }
    | undefined;
  speech?:
    | {
        mode?: 'auto' | 'screen-reader' | 'standalone' | undefined;
        verbosity?: 'terse' | 'normal' | 'verbose' | undefined;
        locale?: string | undefined;
        announceAnchors?: boolean | undefined;
      }
    | undefined;
  ui?:
    | {
        controls?: boolean | undefined;
        container?: HTMLElement | undefined;
        theme?: 'auto' | 'light' | 'dark' | undefined;
      }
    | undefined;
  remote?: unknown | undefined;
  onReady?: ((e: ReadyEvent) => void) | undefined;
  onError?: ((e: AuraGraphError) => void) | undefined;
  onTierChange?: ((e: TierChangeEvent) => void) | undefined;
  onPointFocus?: ((e: PointFocusEvent) => void) | undefined;
  onPlaybackEnd?: ((e: PlaybackEndEvent) => void) | undefined;
}

export interface ReadyEvent {
  instance: AuraGraphInstance;
  provenance: Provenance;
  pointCount: number;
  seriesCount: number;
}

export interface TierChangeEvent {
  from: Tier;
  to: Tier;
}

export interface PointFocusEvent {
  seriesIndex: number;
  pointIndex: number;
  point: DataPoint;
  landmark?: Landmark | undefined;
}

export interface PlaybackEndEvent {
  tier: Tier;
  completed: boolean;
}

export interface Events {
  ready: (e: ReadyEvent) => void;
  error: (e: AuraGraphError) => void;
  tierchange: (e: TierChangeEvent) => void;
  pointfocus: (e: PointFocusEvent) => void;
  playbackend: (e: PlaybackEndEvent) => void;
}

let nextInstanceId = 1;

export class AuraGraphInstance {
  readonly id: string;
  private _model: ChartModel;
  private _provenance: Provenance;
  private _status: InstanceStatus = 'initializing';
  private targetEl: HTMLElement;
  private options: AttachOptions;
  private prefs: Preferences;

  private analysis: Analysis;
  private a11yTree: A11yTreeHandle;
  private cursor: CursorState;
  private tierState: TierMachineState;

  private audioCtx: AudioContext | null = null;
  private bus: AudioBus | null = null;
  private scheduler: LookaheadScheduler | null = null;
  private unbindKeyboard: (() => void) | null = null;
  private unbindTouch: TouchControllerHandle | null = null;
  private unbindVisibility: (() => void) | null = null;
  private activeDrone: DroneHandle | null = null;
  private speechSynth: StandaloneSpeechSynthesizer;
  private speechManager: SpeechModeManager;

  private eventListeners = new Map<keyof Events, Set<(payload: unknown) => void>>();

  constructor(targetEl: HTMLElement, options?: AttachOptions) {
    this.id = `ag-${nextInstanceId++}`;
    this.targetEl = targetEl;
    this.options = options ?? {};

    // 1. Resolve Preferences (User options > Stored preferences > Default preferences)
    const stored = loadStoredPreferences();
    const storedDomainPrefs = storedToPreferences(stored);
    this.prefs = {
      audio: {
        volume:
          this.options.audio?.volume ??
          storedDomainPrefs.audio.volume ??
          DEFAULT_PREFERENCES.audio.volume,
        speed:
          this.options.audio?.speed ??
          storedDomainPrefs.audio.speed ??
          DEFAULT_PREFERENCES.audio.speed,
        scale:
          this.options.audio?.scale ??
          storedDomainPrefs.audio.scale ??
          DEFAULT_PREFERENCES.audio.scale,
        referenceDrone:
          this.options.audio?.referenceDrone ??
          storedDomainPrefs.audio.referenceDrone ??
          DEFAULT_PREFERENCES.audio.referenceDrone,
        monoSafe:
          this.options.audio?.monoSafe ??
          storedDomainPrefs.audio.monoSafe ??
          DEFAULT_PREFERENCES.audio.monoSafe,
        calmMode:
          this.options.audio?.calmMode ??
          storedDomainPrefs.audio.calmMode ??
          DEFAULT_PREFERENCES.audio.calmMode,
        multiSeriesMode:
          this.options.audio?.multiSeriesMode ??
          storedDomainPrefs.audio.multiSeriesMode ??
          DEFAULT_PREFERENCES.audio.multiSeriesMode ??
          'solo',
      },
      speech: {
        mode:
          this.options.speech?.mode ??
          storedDomainPrefs.speech.mode ??
          DEFAULT_PREFERENCES.speech.mode,
        verbosity:
          this.options.speech?.verbosity ??
          storedDomainPrefs.speech.verbosity ??
          DEFAULT_PREFERENCES.speech.verbosity,
        announceAnchors:
          this.options.speech?.announceAnchors ??
          storedDomainPrefs.speech.announceAnchors ??
          DEFAULT_PREFERENCES.speech.announceAnchors,
      },
    };

    // 2. Extract or accept data
    const { model, provenance } = this.resolveModelAndProvenance();
    this._model = model;
    this._provenance = provenance;

    // 3. Compute analysis
    this.analysis = analyzeModel(this._model);

    // 4. Mount A11y DOM tree
    const mountTarget =
      this.targetEl.tagName?.toUpperCase() === 'CANVAS'
        ? this.targetEl.parentElement || this.targetEl
        : this.targetEl;
    this.a11yTree = mountA11yTree(mountTarget, this._model, this.analysis, {
      id: this.id,
      verbosity: this.prefs.speech.verbosity,
      locale: this.options.speech?.locale ?? this._model.locale,
    });

    // 5. Speech & Input managers
    this.speechSynth = new StandaloneSpeechSynthesizer({ bus: this.bus ?? undefined });
    this.speechManager = new SpeechModeManager(this.prefs.speech.mode, undefined, {
      liveRegions: this.a11yTree.regions,
      standaloneSynth: this.speechSynth,
    });

    // 6. Initialize FSM & Cursor
    const pointCount = this._model.series[0]?.points.length ?? 0;
    this.cursor = createCursor(this._model.series.length, pointCount);
    this.tierState = createTierMachine();

    // 7. Bind Keyboard & Touch actions
    this.bindKeyboard();
    this.bindTouch();

    this._status = 'ready';

    // 7. Fire onReady
    const readyEv: ReadyEvent = {
      instance: this,
      provenance: this._provenance,
      pointCount: this._model.series.reduce((sum, s) => sum + s.points.length, 0),
      seriesCount: this._model.series.length,
    };
    this.options.onReady?.(readyEv);
    this.emit('ready', readyEv);
  }

  get model(): Readonly<ChartModel> {
    return this._model;
  }

  get provenance(): Readonly<Provenance> {
    return this._provenance;
  }

  get status(): InstanceStatus {
    return this._status;
  }

  get preferences(): Readonly<Preferences> {
    return this.prefs;
  }

  get cursorState(): Readonly<CursorState> {
    return this.cursor;
  }

  get tier(): Tier {
    return this.tierState.currentTier;
  }

  get a11y(): Readonly<A11yTreeHandle> {
    return this.a11yTree;
  }

  get target(): HTMLElement {
    return this.targetEl;
  }

  updatePreferences(updates: {
    audio?: Partial<Preferences['audio']>;
    speech?: Partial<Preferences['speech']>;
  }): void {
    this.prefs = {
      audio: {
        ...this.prefs.audio,
        ...(updates.audio ?? {}),
      },
      speech: {
        ...this.prefs.speech,
        ...(updates.speech ?? {}),
      },
    };

    if (updates.audio?.volume != null && this.bus) {
      this.bus.setMasterVolume(this.prefs.audio.volume);
    }

    if (updates.speech?.mode != null) {
      this.speechManager.setMode(this.prefs.speech.mode);
    }

    saveStoredPreferences({
      audio: {
        volume: this.prefs.audio.volume,
        speed: this.prefs.audio.speed,
        scale: this.prefs.audio.scale,
        drone: this.prefs.audio.referenceDrone,
        monoSafe: this.prefs.audio.monoSafe,
        calmMode: this.prefs.audio.calmMode,
      },
      speech: {
        mode: this.prefs.speech.mode,
        verbosity: this.prefs.speech.verbosity,
        announceAnchors: this.prefs.speech.announceAnchors,
      },
    });
  }

  get speechMode(): 'screen-reader' | 'standalone' {
    return this.speechManager.effective;
  }

  setSpeechMode(mode: 'auto' | 'screen-reader' | 'standalone'): void {
    this.updatePreferences({ speech: { mode } });
  }

  announce(
    message: string,
    options?: { priority?: 'polite' | 'assertive'; immediate?: boolean },
  ): void {
    this.speechManager.announce(message, options);
  }

  // ── Playback API ──

  /**
   * Tier 1 Continuous Overview playback.
   */
  async playOverview(): Promise<void> {
    try {
      this.ensureAudioEngine();
      if (!this.scheduler || !this.bus) return;

      this.stop(); // silences any prior playback immediately
      const prevTier = this.tierState.currentTier;
      this.tierState = transitionTier(this.tierState, { type: 'TRIGGER_OVERVIEW' });
      this._status = 'playing';
      this.emitTierChange(prevTier);

      const plan = buildPlan(this._model, 1, this.prefs, { analysis: this.analysis });
      this.announce('Playing overview', { priority: 'polite' });

      // Reference drone (AG-53): continuous tone at data mean pitch
      if (this.prefs.audio.referenceDrone && this.audioCtx && this.bus) {
        const s = this._model.series[0];
        const stats = s ? this.analysis.stats.get(s.id) : undefined;
        const meanVal = stats?.mean ?? 50;
        const voiceReg = getVoiceRegister(s?.voiceId ?? 'crystal-bell', false);
        const midi = valueToMidi(meanVal, stats?.min ?? 0, stats?.max ?? 100, {
          scaleType: this.prefs.audio.scale,
          scaleMode: s?.scale ?? 'linear',
          minMidi: voiceReg.minMidi,
          maxMidi: voiceReg.maxMidi,
        });
        const droneHz = midiToFrequency(midi);
        this.activeDrone = startReferenceDrone(this.audioCtx, this.bus.nodes.droneInput, droneHz);
      }

      this.scheduler.start(plan, {
        onComplete: () => {
          this.activeDrone?.stop();
          this.activeDrone = null;
          const prevTier1 = this.tierState.currentTier;
          this.tierState = transitionTier(this.tierState, {
            type: 'PLAYBACK_ENDED',
          });
          this._status = 'ready';
          this.emitTierChange(prevTier1);
          const endEv: PlaybackEndEvent = { tier: 1, completed: true };
          this.options.onPlaybackEnd?.(endEv);
          this.emit('playbackend', endEv);
        },
      });
    } catch (err) {
      this.handleError(err);
    }
  }

  /**
   * Tier 2 Landmark Digest playback.
   */
  async playDigest(): Promise<void> {
    try {
      this.stop();
      const prevTier2 = this.tierState.currentTier;
      this.tierState = transitionTier(this.tierState, { type: 'TRIGGER_LANDMARKS' });
      this._status = 'playing';
      this.emitTierChange(prevTier2);

      const s = this._model.series[this.cursor.seriesIndex] || this._model.series[0];
      const stats = s ? this.analysis.stats.get(s.id) : undefined;
      const lms = s ? this.analysis.landmarks.filter((lm) => lm.seriesId === s.id) : [];

      let shapeText = '';
      if (s && stats) {
        const shape = analyzeShape(s, stats, lms);
        shapeText = formatShapeDigest(s, shape.synopsis, lms, this._model.type, this._model.title);
      }

      const typePhrase = withArticle(formatChartTypeName(this._model.type));
      const titleClause = this._model.title ? ` titled ${this._model.title}` : '';
      const fallbackAnnouncement = `This is ${typePhrase}${titleClause}. No landmarks detected.`;

      const announcement = shapeText
        ? `Playing landmark digest. ${shapeText}`
        : `Playing landmark digest. ${fallbackAnnouncement}`;

      // 1. Announce to live regions for screen readers
      this.announce(announcement, { priority: 'polite' });
      this.a11yTree.regions.announcePolite(announcement);

      // 2. Speak aloud via Web Speech API so user hears the voice explanation instead of musical notes
      this.speakAloud(announcement, () => {
        const prevTier3 = this.tierState.currentTier;
        this.tierState = transitionTier(this.tierState, {
          type: 'PLAYBACK_ENDED',
        });
        this._status = 'ready';
        this.emitTierChange(prevTier3);
        const endEv: PlaybackEndEvent = { tier: 2, completed: true };
        this.options.onPlaybackEnd?.(endEv);
        this.emit('playbackend', endEv);
      });
    } catch (err) {
      this.handleError(err);
    }
  }

  /**
   * Tier 2: Spoken voice explanation of curve shape.
   */
  speakShapeDigest(): void {
    void this.playDigest();
  }

  /**
   * Pause current playback.
   */
  pause(): void {
    if (this.scheduler?.getStatus() === 'playing') {
      this.scheduler.pause();
      this._status = 'paused';
      this.activeDrone?.stop();
      this.activeDrone = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.pause();
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Stop all audio within <= 100ms per WCAG 1.4.2 / 2.1.2.
   * Silences voices, resets to Tier 0, announces via assertive live region.
   */
  stop(): void {
    if (this.activeDrone) {
      this.activeDrone.stop();
      this.activeDrone = null;
    }
    if (this.scheduler) {
      this.scheduler.stop();
    }
    if (this.bus) {
      this.bus.stopAll();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    this.speechSynth.cancel();

    const wasPlaying = this._status === 'playing';
    this.tierState = transitionTier(this.tierState, { type: 'ESCAPE' });
    this._status = 'ready';

    if (wasPlaying) {
      this.announce('Playback stopped.', { priority: 'assertive' });
      const endEv: PlaybackEndEvent = {
        tier: this.tierState.currentTier,
        completed: false,
      };
      this.options.onPlaybackEnd?.(endEv);
      this.emit('playbackend', endEv);
    }
  }

  /**
   * Plays a 440 Hz volume calibration tone per AG-61.
   */
  playCalibrationTone(): CalibrationHandle | null {
    this.ensureAudioEngine();
    if (!this.audioCtx || !this.bus) return null;
    return playCalibrationTone(this.audioCtx, this.bus.nodes.voiceInput);
  }

  /**
   * Tier 0 Context Preamble repeat.
   */
  speakContext(): void {
    const text = formatPreamble(this._model, {
      provenance: this._provenance,
      verbosity: this.prefs.speech.verbosity,
    });
    this.a11yTree.regions.announcePolite(text);
  }

  // ── Navigation API (Tier 3) ──

  focusPoint(seriesIndex: number, pointIndex: number): void {
    const s = this._model.series[seriesIndex];
    if (!s) return;
    const pt = s.points[pointIndex];
    if (!pt) return;

    this.cursor = { ...this.cursor, seriesIndex, pointIndex };

    // 1. Move roving tabindex and focus (triggers native SR speech)
    this.a11yTree.roving.focusPoint(seriesIndex, pointIndex);

    // 2. Realize audio note for focused point
    this.sonifyCurrentPoint(seriesIndex, pointIndex);

    // 3. Emit pointfocus event
    const landmark = this.findLandmark(seriesIndex, pointIndex);
    const focusEv: PointFocusEvent = {
      seriesIndex,
      pointIndex,
      point: pt,
      ...(landmark ? { landmark } : {}),
    };
    this.options.onPointFocus?.(focusEv);
    this.emit('pointfocus', focusEv);
  }

  next(): void {
    if (this.cursor.pointIndex >= this.cursor.totalPoints - 1) {
      this.a11yTree.regions.announceAssertive('End of data.');
      return;
    }
    const res = moveNext(this.cursor);
    this.cursor = res.cursor;
    this.focusPoint(this.cursor.seriesIndex, this.cursor.pointIndex);
  }

  previous(): void {
    if (this.cursor.pointIndex <= 0) {
      this.a11yTree.regions.announceAssertive('Start of data.');
      return;
    }
    const res = movePrev(this.cursor);
    this.cursor = res.cursor;
    this.focusPoint(this.cursor.seriesIndex, this.cursor.pointIndex);
  }

  jumpForward(): void {
    const res = jumpForward(this.cursor);
    this.cursor = res.cursor;
    this.focusPoint(this.cursor.seriesIndex, this.cursor.pointIndex);
  }

  jumpBackward(): void {
    const res = jumpBackward(this.cursor);
    this.cursor = res.cursor;
    this.focusPoint(this.cursor.seriesIndex, this.cursor.pointIndex);
  }

  first(): void {
    const res = moveToStart(this.cursor);
    this.cursor = res.cursor;
    this.focusPoint(this.cursor.seriesIndex, this.cursor.pointIndex);
  }

  last(): void {
    const res = moveToEnd(this.cursor);
    this.cursor = res.cursor;
    this.focusPoint(this.cursor.seriesIndex, this.cursor.pointIndex);
  }

  nextSeries(): void {
    const prevSeries = this.cursor.seriesIndex;
    const res = moveNextSeries(this.cursor);
    this.cursor = res.cursor;
    if (this.cursor.seriesIndex !== prevSeries) {
      const s = this._model.series[this.cursor.seriesIndex];
      if (s) {
        // Update totalPoints to match the new series' actual length (BUG-3 fix)
        const newTotalPoints = s.points.length;
        this.cursor = {
          ...this.cursor,
          totalPoints: newTotalPoints,
          pointIndex: Math.min(this.cursor.pointIndex, newTotalPoints - 1),
        };
        this.a11yTree.regions.announcePolite(
          `Switched to Series ${this.cursor.seriesIndex + 1}, ${s.name}`,
        );
      }
      this.focusPoint(this.cursor.seriesIndex, this.cursor.pointIndex);
    }
  }

  prevSeries(): void {
    const prevSeries = this.cursor.seriesIndex;
    const res = movePrevSeries(this.cursor);
    this.cursor = res.cursor;
    if (this.cursor.seriesIndex !== prevSeries) {
      const s = this._model.series[this.cursor.seriesIndex];
      if (s) {
        // Update totalPoints to match the new series' actual length (BUG-3 fix)
        const newTotalPoints = s.points.length;
        this.cursor = {
          ...this.cursor,
          totalPoints: newTotalPoints,
          pointIndex: Math.min(this.cursor.pointIndex, newTotalPoints - 1),
        };
        this.a11yTree.regions.announcePolite(
          `Switched to Series ${this.cursor.seriesIndex + 1}, ${s.name}`,
        );
      }
      this.focusPoint(this.cursor.seriesIndex, this.cursor.pointIndex);
    }
  }

  nextLandmark(): void {
    const currIdx = this.cursor.pointIndex;
    const s = this._model.series[this.cursor.seriesIndex];
    const lm = this.analysis.landmarks.find(
      (l) => (s ? l.seriesId === s.id : false) && l.pointIndex > currIdx,
    );
    if (lm) {
      this.focusPoint(this.cursor.seriesIndex, lm.pointIndex);
    } else {
      this.a11yTree.regions.announceAssertive('No further landmarks.');
    }
  }

  prevLandmark(): void {
    const currIdx = this.cursor.pointIndex;
    const s = this._model.series[this.cursor.seriesIndex];
    const lms = this.analysis.landmarks.filter(
      (l) => (s ? l.seriesId === s.id : false) && l.pointIndex < currIdx,
    );
    const lm = lms[lms.length - 1];
    if (lm) {
      this.focusPoint(this.cursor.seriesIndex, lm.pointIndex);
    } else {
      this.a11yTree.regions.announceAssertive('No previous landmarks.');
    }
  }

  soloSeries(index: number | null): void {
    if (index !== null) {
      const res = applySoloSeries(this.cursor, index);
      this.cursor = res.cursor;
      const s = this._model.series[index];
      this.a11yTree.regions.announcePolite(`Soloed Series ${index + 1}${s ? `, ${s.name}` : ''}`);
    } else {
      this.a11yTree.regions.announcePolite('Showing all series');
    }
  }

  // ── Data Access ──

  getAnalysis(): Analysis {
    return this.analysis;
  }

  getTextSummary(): string {
    return formatPreamble(this._model, {
      provenance: this._provenance,
      verbosity: this.prefs.speech.verbosity,
    });
  }

  getTable(): HTMLTableElement {
    return this.a11yTree.tableElement;
  }

  exportCSV(): Blob {
    const lines: string[] = [];
    const xHeader = this._model.xAxis.label || 'X';
    const seriesHeaders = this._model.series.map((s) => `"${s.name.replace(/"/g, '""')}"`);
    lines.push([`"${xHeader.replace(/"/g, '""')}"`, ...seriesHeaders].join(','));

    const maxPoints = Math.max(...this._model.series.map((s) => s.points.length), 0);
    for (let p = 0; p < maxPoints; p++) {
      const firstSeriesPoint = this._model.series[0]?.points[p];
      const xVal = firstSeriesPoint
        ? `"${String(firstSeriesPoint.x).replace(/"/g, '""')}"`
        : `"${p}"`;
      const rowVals: string[] = [xVal];

      for (let s = 0; s < this._model.series.length; s++) {
        const pt = this._model.series[s]?.points[p];
        rowVals.push(pt && pt.y !== null ? String(pt.y) : '');
      }
      lines.push(rowVals.join(','));
    }

    return new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  }

  // ── Lifecycle & Updates ──

  async refresh(): Promise<void> {
    const { model, provenance } = this.resolveModelAndProvenance();
    this.updateModel(model, provenance);
  }

  update(data: ChartModelInput): void {
    const parsed = parseChartModel(data);
    const provenance: Provenance = {
      tier: 'A',
      adapter: 'direct-input',
      confidence: 1.0,
      isEstimated: false,
      extractedAt: Date.now(),
      warnings: [...parsed.warnings],
    };
    this.updateModel(parsed.model, provenance);
  }

  setOptions(newOpts: Partial<AttachOptions>): void {
    this.options = { ...this.options, ...newOpts };
    if (newOpts.audio?.volume != null) {
      this.prefs = {
        ...this.prefs,
        audio: { ...this.prefs.audio, volume: newOpts.audio.volume },
      };
      if (this.bus) {
        this.bus.setMasterVolume(newOpts.audio.volume);
      }
      saveStoredPreferences({ audio: { volume: newOpts.audio.volume } });
    }
    if (newOpts.audio?.speed != null) {
      this.prefs = {
        ...this.prefs,
        audio: { ...this.prefs.audio, speed: newOpts.audio.speed },
      };
      saveStoredPreferences({ audio: { speed: newOpts.audio.speed } });
    }
  }

  detach(): void {
    this.stop();
    this.unbindKeyboard?.();
    this.unbindTouch?.detach();
    this.speechManager.destroy();
    this.unbindVisibility?.();
    this.a11yTree.unmount();
    this.eventListeners.clear();

    // Release audio graph and context to prevent resource leaks (BUG-5 fix)
    if (this.bus) {
      this.bus.disconnect();
      this.bus = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {
        // Ignore close errors (context may already be closing)
      });
      this.audioCtx = null;
    }
    this.scheduler = null;
    this._status = 'ready';
  }

  destroy(): void {
    this.detach();
  }

  getPreferences(): Readonly<Preferences> {
    return this.prefs;
  }

  on<K extends keyof Events>(event: K, handler: Events[K]): () => void {
    let set = this.eventListeners.get(event);
    if (!set) {
      set = new Set();
      this.eventListeners.set(event, set);
    }
    const fn = handler as unknown as (payload: unknown) => void;
    set.add(fn);
    return () => {
      set?.delete(fn);
    };
  }

  // ── Private Helpers ──

  private resolveModelAndProvenance(): {
    model: ChartModel;
    provenance: Provenance;
  } {
    if (this.options.data) {
      const parsed = parseChartModel(this.options.data);
      return {
        model: parsed.model,
        provenance: {
          tier: 'A',
          adapter: 'direct-input',
          confidence: 1.0,
          isEstimated: false,
          extractedAt: Date.now(),
          warnings: [...parsed.warnings],
        },
      };
    }

    // Walk the extraction ladder: try each adapter in tier order (A→E)
    const result = globalAdapterRegistry.extractWithLadderSync(
      this.targetEl,
      this.options.adapter,
    );

    if (!result) {
      throw new AuraGraphError(
        ErrorCode.NO_ADAPTER,
        'No registered adapter could read this chart. Pass options.data explicitly.',
      );
    }

    return {
      model: result.model.model,
      provenance: result.provenance,
    };
  }

  private updateModel(model: ChartModel, provenance: Provenance): void {
    this._model = model;
    this._provenance = provenance;
    this.analysis = analyzeModel(model);
    const pointCount = model.series[0]?.points.length ?? 0;
    this.cursor = createCursor(model.series.length, pointCount);

    // Remount a11y DOM
    this.a11yTree.unmount();
    const mountTarget =
      this.targetEl.tagName?.toUpperCase() === 'CANVAS'
        ? this.targetEl.parentElement || this.targetEl
        : this.targetEl;
    this.a11yTree = mountA11yTree(mountTarget, this._model, this.analysis, {
      id: this.id,
      verbosity: this.prefs.speech.verbosity,
      locale: this.options.speech?.locale ?? this._model.locale,
    });

    this.speechManager.setServices({ liveRegions: this.a11yTree.regions });
    this.bindKeyboard();
    this.bindTouch();
  }

  private ensureAudioEngine(): void {
    if (!this.audioCtx) {
      const AudioCtx =
        typeof window !== 'undefined'
          ? window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
          : undefined;
      if (AudioCtx) {
        try {
          this.audioCtx = new AudioCtx();
        } catch {
          // Autoplay policy or headless mock
        }
      }
    }

    if (this.audioCtx && !this.bus) {
      this.bus = new AudioBus(this.audioCtx);
      this.bus.setMasterVolume(this.prefs.audio.volume);
      this.speechSynth.setAudioBus(this.bus);
      this.scheduler = new LookaheadScheduler(this.audioCtx, this.bus);
      this.unbindVisibility = setupVisibilityListener(() => this.stop());
    }
  }

  private sonifyCurrentPoint(seriesIndex: number, pointIndex: number): void {
    try {
      this.ensureAudioEngine();
      if (!this.audioCtx || !this.bus) return;

      const plan = buildPlan(this._model, 3, this.prefs, {
        seriesIndex,
        pointIndex,
        analysis: this.analysis,
      });
      const pointEvent = plan.events[0];

      if (pointEvent) {
        realizeEvent(this.audioCtx, this.bus, pointEvent, this.audioCtx.currentTime);
      }
    } catch {
      // Graceful degradation: never crash on audio gesture failure
    }
  }

  private findLandmark(seriesIndex: number, pointIndex: number): Landmark | undefined {
    const s = this._model.series[seriesIndex];
    if (!s) return undefined;
    return this.analysis.landmarks.find(
      (lm) => lm.seriesId === s.id && lm.pointIndex === pointIndex,
    );
  }

  private emitTierChange(previousTier: Tier): void {
    const ev: TierChangeEvent = {
      from: previousTier,
      to: this.tierState.currentTier,
    };
    this.options.onTierChange?.(ev);
    this.emit('tierchange', ev);
  }

  private emit<K extends keyof Events>(event: K, payload: Parameters<Events[K]>[0]): void {
    const set = this.eventListeners.get(event);
    if (set) {
      for (const handler of set) {
        try {
          handler(payload);
        } catch {
          // Ignore handler exceptions
        }
      }
    }
  }

  private handleError(err: unknown): void {
    const auraErr =
      err instanceof AuraGraphError
        ? err
        : new AuraGraphError(
            ErrorCode.INVALID_TARGET,
            err instanceof Error ? err.message : String(err),
          );
    this._status = 'error';
    this.options.onError?.(auraErr);
    this.emit('error', auraErr);
  }

  private bindKeyboard(): void {
    this.unbindKeyboard?.();
    this.unbindKeyboard = bindKeyboardController(this.a11yTree.rootElement, {
      onPlayOverviewToggle: () => {
        if (this._status === 'playing') {
          this.pause();
        } else {
          void this.playOverview();
        }
      },
      onStop: () => {
        this.stop();
      },
      onNextPoint: () => this.next(),
      onPrevPoint: () => this.previous(),
      onJumpForward: () => this.jumpForward(),
      onJumpBackward: () => this.jumpBackward(),
      onFirstPoint: () => this.first(),
      onLastPoint: () => this.last(),
      onNextSeries: () => this.nextSeries(),
      onPrevSeries: () => this.prevSeries(),
      onNextLandmark: () => this.nextLandmark(),
      onPrevLandmark: () => this.prevLandmark(),
      onSoloSeries: (s) => this.soloSeries(s),
      onAllSeries: () => this.soloSeries(null),
      onPlayDigest: () => void this.playDigest(),
      onSpeakContext: () => this.speakContext(),
      onToggleTable: () => {
        toggleAccessibleTable(this.a11yTree.tableElement, this.a11yTree.chartElement);
      },
      onDescribe: () => {
        // Tier 3: Detailed coordinate summary with peak, min, coordinates
        this.speakDetailedSummary();
      },
      onSpeedUp: () => {
        const nextSpeed = Math.min(3.0, Math.round((this.prefs.audio.speed + 0.25) * 100) / 100);
        this.prefs = {
          ...this.prefs,
          audio: { ...this.prefs.audio, speed: nextSpeed },
        };
        saveStoredPreferences({ audio: { speed: nextSpeed } });
        this.a11yTree.regions.announcePolite(`Speed ${nextSpeed.toFixed(2)}x`);
      },
      onSpeedDown: () => {
        const nextSpeed = Math.max(0.5, Math.round((this.prefs.audio.speed - 0.25) * 100) / 100);
        this.prefs = {
          ...this.prefs,
          audio: { ...this.prefs.audio, speed: nextSpeed },
        };
        saveStoredPreferences({ audio: { speed: nextSpeed } });
        this.a11yTree.regions.announcePolite(`Speed ${nextSpeed.toFixed(2)}x`);
      },
      onHelp: () => {
        this.a11yTree.regions.announcePolite(
          'Keyboard shortcuts: Space for sound overview, S for shape digest, D for detailed description, arrows to navigate points, L for next landmark, Shift L for previous landmark, T for table, Escape to stop. On mobile: double-tap for overview, three-finger tap for shape digest, long press for details, swipe to navigate.',
        );
      },
    });
  }

  /**
   * Tier 3: Speak a detailed summary of the current series data.
   * Includes: chart title, peak value and position, lowest value and position,
   * mean, range, trend, and number of data points.
   */
  speakDetailedSummary(): void {
    this.stop(); // Stop any audio tones so voice is completely clear
    const s = this._model.series[this.cursor.seriesIndex];
    if (!s) return;

    const stats = this.analysis.stats.get(s.id);
    if (!stats) return;

    // Find peak and trough points
    const peakPt = s.points.find((p) => p.y === stats.max);
    const troughPt = s.points.find((p) => p.y === stats.min);
    const unit = s.unit ? ` ${s.unit}` : '';

    const parts: string[] = [];

    // Chart context: explicitly announce graph type first
    const typePhrase = withArticle(formatChartTypeName(this._model.type));
    const titleClause = this._model.title ? ` titled ${this._model.title}` : '';
    parts.push(`This is ${typePhrase}${titleClause}. Detailed breakdown for ${s.name}`);

    // Peak
    if (peakPt && peakPt.y !== null) {
      parts.push(`Highest value: ${peakPt.yLabel}${unit} at ${peakPt.xLabel}`);
    }

    // Trough
    if (troughPt && troughPt.y !== null) {
      parts.push(`Lowest value: ${troughPt.yLabel}${unit} at ${troughPt.xLabel}`);
    }

    // Mean and range
    parts.push(`Average value: ${stats.mean}${unit}`);
    parts.push(`Range: ${stats.min} to ${stats.max}${unit}`);

    // Trend
    const trendNames: Record<string, string> = {
      rising: 'upward',
      falling: 'downward',
      flat: 'flat with minimal change',
      volatile: 'volatile with frequent fluctuations',
    };
    parts.push(`Overall trend: ${trendNames[stats.trend] ?? stats.trend}`);

    // Data points
    parts.push(`Total data points: ${s.points.length}`);

    // First and last values
    const firstPt = s.points[0];
    const lastPt = s.points[s.points.length - 1];
    if (firstPt && firstPt.y !== null && lastPt && lastPt.y !== null) {
      const change = lastPt.y - firstPt.y;
      const pctChange = firstPt.y !== 0
        ? Math.round((change / Math.abs(firstPt.y)) * 100)
        : 0;
      parts.push(
        `From ${firstPt.xLabel} (${firstPt.yLabel}) to ${lastPt.xLabel} (${lastPt.yLabel}), ` +
        `a ${change >= 0 ? 'gain' : 'loss'} of ${Math.abs(pctChange)}%`,
      );
    }

    const fullText = parts.join('. ') + '.';
    this.announce(fullText, { priority: 'polite', immediate: true });
    this.a11yTree.regions.announcePolite(fullText);
    this.speakAloud(fullText);
  }

  /**
   * Speaks text aloud through browser Web Speech API (window.speechSynthesis)
   * so all users hear the voice explanation directly through speakers.
   */
  private speakAloud(text: string, onEnd?: () => void): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        utterance.lang = this.options.speech?.locale ?? this._model.locale ?? 'en-US';

        let ended = false;
        const handleEnd = () => {
          if (!ended) {
            ended = true;
            onEnd?.();
          }
        };

        utterance.onend = handleEnd;
        utterance.onerror = handleEnd;

        // Keep reference to prevent GC bug in Chromium
        (window as unknown as { __ag_utterance?: SpeechSynthesisUtterance }).__ag_utterance = utterance;

        window.speechSynthesis.speak(utterance);
      } catch {
        setTimeout(() => onEnd?.(), 500);
      }
    } else {
      setTimeout(() => onEnd?.(), 500);
    }
  }

  private bindTouch(): void {
    this.unbindTouch?.detach();
    const mountTarget =
      this.targetEl.tagName?.toUpperCase() === 'CANVAS'
        ? this.targetEl.parentElement || this.targetEl
        : this.targetEl;
    this.unbindTouch = bindTouchController(mountTarget, {
      onNext: () => this.next(),
      onPrev: () => this.previous(),
      onNextSeries: () => this.nextSeries(),
      onPrevSeries: () => this.prevSeries(),
      onTwoFingerTap: () => {
        // Tier 1: Play overview
        void this.playOverview();
      },
      onDoubleTap: () => {
        // Tier 1: Toggle play/pause
        if (this._status === 'playing') {
          this.pause();
        } else {
          void this.playOverview();
        }
      },
      onThreeFingerTap: () => {
        // Tier 2: Shape & Landmark Digest
        void this.playDigest();
      },
      onLongPress: () => {
        // Tier 3: Detailed Coordinate Summary
        this.speakDetailedSummary();
      },
      onStop: () => {
        this.stop();
      },
    });
  }
}

/**
 * Static AuraGraph entry point.
 */
export class AuraGraph {
  static readonly version = '0.0.1';
  static readonly grammarVersion = 'ASL-1';
  private static defaultOptions: Partial<AttachOptions> = {};
  private static activeInstances: AuraGraphInstance[] = [];

  /**
   * Register a DataSourceAdapter.
   */
  static register(adapter: DataSourceAdapter): void {
    globalAdapterRegistry.register(adapter);
  }

  /**
   * Configure page-wide defaults.
   */
  static configure(defaults: Partial<AttachOptions>): void {
    AuraGraph.defaultOptions = { ...AuraGraph.defaultOptions, ...defaults };
  }

  /**
   * Attach AuraGraph engine to one chart element or CSS selector.
   */
  static attach(target: HTMLElement | string, options?: AttachOptions): AuraGraphInstance {
    let el: HTMLElement | null = null;
    if (typeof target === 'string') {
      if (typeof document !== 'undefined') {
        el = document.querySelector<HTMLElement>(target);
      }
    } else if (target instanceof HTMLElement) {
      el = target;
    }

    if (!el) {
      throw new AuraGraphError(
        ErrorCode.INVALID_TARGET,
        `Invalid attach target: element "${String(target)}" not found.`,
      );
    }

    const mergedOptions: AttachOptions = {
      ...AuraGraph.defaultOptions,
      ...options,
    };

    const instance = new AuraGraphInstance(el, mergedOptions);
    AuraGraph.activeInstances.push(instance);
    return instance;
  }

  /**
   * Attach to all matching elements. Elements that fail extraction are skipped.
   */
  static attachAll(selector: string, options?: AttachOptions): AuraGraphInstance[] {
    if (typeof document === 'undefined') return [];
    const elements = document.querySelectorAll<HTMLElement>(selector);
    const instances: AuraGraphInstance[] = [];

    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (!el) continue;
      try {
        const inst = AuraGraph.attach(el, options);
        instances.push(inst);
      } catch (err) {
        if (options?.onError && err instanceof AuraGraphError) {
          options.onError(err);
        }
      }
    }

    return instances;
  }

  /**
   * Detach all active instances.
   */
  static detachAll(): void {
    for (const inst of AuraGraph.activeInstances) {
      inst.detach();
    }
    AuraGraph.activeInstances = [];
  }
}
