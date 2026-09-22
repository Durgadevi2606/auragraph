/**
 * @module examples/react/useAuraGraph
 * React hook for embedding AuraGraph accessible sonification on chart refs (AG-77).
 */

import { useEffect, useRef, useState, type RefObject } from 'react';
import { AuraGraph, type AuraGraphInstance, type AttachOptions } from '@auragraph/core';

export interface UseAuraGraphReturn {
  instance: AuraGraphInstance | null;
  status: string;
  speechMode: 'screen-reader' | 'standalone' | null;
  playOverview: () => Promise<void>;
  stop: () => void;
}

export function useAuraGraph(
  containerRef: RefObject<HTMLElement>,
  options?: AttachOptions,
): UseAuraGraphReturn {
  const [instance, setInstance] = useState<AuraGraphInstance | null>(null);
  const [status, setStatus] = useState<string>('initializing');
  const [speechMode, setSpeechMode] = useState<'screen-reader' | 'standalone' | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const inst = AuraGraph.attach(el, {
      ...optionsRef.current,
      onReady: (e) => {
        setInstance(e.instance);
        setStatus(e.instance.status);
        setSpeechMode(e.instance.speechMode);
        optionsRef.current?.onReady?.(e);
      },
    });

    setInstance(inst);
    setStatus(inst.status);
    setSpeechMode(inst.speechMode);

    const unsubTier = inst.on('tierchange', () => {
      setStatus(inst.status);
    });

    const unsubPlayEnd = inst.on('playbackend', () => {
      setStatus(inst.status);
    });

    return () => {
      unsubTier();
      unsubPlayEnd();
      inst.detach();
      setInstance(null);
    };
  }, [containerRef]);

  const playOverview = async () => {
    if (instance) {
      await instance.playOverview();
      setStatus(instance.status);
    }
  };

  const stop = () => {
    if (instance) {
      instance.stop();
      setStatus(instance.status);
    }
  };

  return {
    instance,
    status,
    speechMode,
    playOverview,
    stop,
  };
}
