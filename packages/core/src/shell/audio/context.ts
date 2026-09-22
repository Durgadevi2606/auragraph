/**
 * @module shell/audio/context
 * AudioContext lifecycle management per AG-SDS-003 §8 and AG-REV-001 §S-9.
 *
 * Safety & UX Rules:
 * - Nothing plays without a user gesture.
 * - AudioContext created on first interaction and resume()d if suspended.
 * - On visibilitychange to hidden: suspend and stop.
 */

import { AuraGraphError, ErrorCode } from '../../errors';

let activeContext: AudioContext | null = null;
let visibilityCleanup: (() => void) | null = null;

/**
 * Returns the currently active singleton AudioContext, if any.
 */
export function getAudioContext(): AudioContext | null {
  return activeContext;
}

/**
 * Creates or retrieves the singleton AudioContext upon a user gesture.
 * If the context is in 'suspended' state (standard browser autoplay policy),
 * it calls resume().
 *
 * @throws AuraGraphError if Web Audio API is unsupported (AG-E010).
 */
export async function ensureAudioContext(): Promise<AudioContext> {
  if (activeContext && activeContext.state !== 'closed') {
    if (activeContext.state === 'suspended') {
      try {
        await activeContext.resume();
      } catch (err) {
        throw new AuraGraphError(
          ErrorCode.AUTOPLAY_BLOCKED,
          `Failed to resume AudioContext: ${(err as Error).message}`,
          { recoverable: false, cause: err },
        );
      }
    }
    return activeContext;
  }

  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (!AudioCtx) {
    throw new AuraGraphError(
      ErrorCode.NO_AUDIO_CONTEXT,
      'Web Audio API is not supported in this environment.',
      { recoverable: false },
    );
  }

  try {
    activeContext = new AudioCtx();
    if (activeContext.state === 'suspended') {
      await activeContext.resume();
    }
  } catch (err) {
    throw new AuraGraphError(
      ErrorCode.AUTOPLAY_BLOCKED,
      `Failed to initialize AudioContext: ${(err as Error).message}`,
      { recoverable: false, cause: err },
    );
  }

  return activeContext;
}

/**
 * Closes the active AudioContext and cleans up listeners.
 */
export async function closeAudioContext(): Promise<void> {
  if (visibilityCleanup) {
    visibilityCleanup();
    visibilityCleanup = null;
  }

  if (activeContext && activeContext.state !== 'closed') {
    try {
      await activeContext.close();
    } catch {
      // Ignore already-closed errors
    } finally {
      activeContext = null;
    }
  } else {
    activeContext = null;
  }
}

/**
 * Registers a visibilitychange listener (AG-SDS-003 §8).
 * When the document tab is hidden, suspends the AudioContext and executes onHidden callback
 * to halt active playback immediately.
 *
 * @param onHidden Optional callback to notify playback scheduler
 * @returns Cleanup function to remove the listener
 */
export function setupVisibilityListener(onHidden?: () => void): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      onHidden?.();
      if (activeContext && activeContext.state === 'running') {
        activeContext.suspend().catch(() => {});
      }
    }
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);

  const cleanup = () => {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };

  visibilityCleanup = cleanup;
  return cleanup;
}
