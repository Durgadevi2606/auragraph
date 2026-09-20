/**
 * @module domain/mapping/registers
 * Multi-series register window allocation per AG-SDS-003 §3.3.
 * Pure functions — zero browser dependencies.
 */

import type { VoiceId } from '../model/types';
import {
  SOLO_REGISTER,
  VOICE_CONCURRENT_REGISTERS,
  type VoiceRegister,
} from './constants';

/**
 * Returns the active MIDI pitch register for a given voice.
 *
 * Spec (AG-SDS-003 §3.3):
 * Register bias is applied only in concurrent mode so streams separate perceptually.
 * In solo mode, every series uses the full range (C3–C6, 48–84) to maximize resolution.
 *
 * @param voiceId Voice identifier
 * @param isConcurrent Whether multi-series concurrent playback is active
 */
export function getVoiceRegister(
  voiceId: VoiceId,
  isConcurrent: boolean = false
): VoiceRegister {
  if (!isConcurrent) {
    return SOLO_REGISTER;
  }

  return VOICE_CONCURRENT_REGISTERS[voiceId] ?? SOLO_REGISTER;
}
