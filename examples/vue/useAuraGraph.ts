/**
 * @module examples/vue/useAuraGraph
 * Vue 3 composable for embedding AuraGraph accessible sonification on template refs (AG-77).
 */

import { ref, onMounted, onUnmounted, type Ref } from 'vue';
import { AuraGraph, type AuraGraphInstance, type AttachOptions } from '@auragraph/core';

export function useAuraGraph(
  containerRef: Ref<HTMLElement | null>,
  options?: AttachOptions,
) {
  const instance = ref<AuraGraphInstance | null>(null);
  const status = ref<string>('initializing');
  const speechMode = ref<'screen-reader' | 'standalone' | null>(null);

  onMounted(() => {
    const el = containerRef.value;
    if (!el) return;

    const inst = AuraGraph.attach(el, {
      ...options,
      onReady: (e) => {
        instance.value = e.instance;
        status.value = e.instance.status;
        speechMode.value = e.instance.speechMode;
        options?.onReady?.(e);
      },
    });

    instance.value = inst;
    status.value = inst.status;
    speechMode.value = inst.speechMode;

    inst.on('tierchange', () => {
      status.value = inst.status;
    });

    inst.on('playbackend', () => {
      status.value = inst.status;
    });
  });

  onUnmounted(() => {
    if (instance.value) {
      instance.value.detach();
      instance.value = null;
    }
  });

  const playOverview = async () => {
    if (instance.value) {
      await instance.value.playOverview();
      status.value = instance.value.status;
    }
  };

  const stop = () => {
    if (instance.value) {
      instance.value.stop();
      status.value = instance.value.status;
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
