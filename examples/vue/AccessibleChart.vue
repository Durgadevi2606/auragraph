<template>
  <div class="accessible-chart-card">
    <h3>{{ title }}</h3>
    <div
      ref="chartRef"
      class="chart-display-area"
      tabindex="0"
    >
      <slot>
        <p class="chart-placeholder">Chart Rendering Area</p>
      </slot>
    </div>

    <div class="chart-controls">
      <button type="button" @click="playOverview">▶ Play Overview</button>
      <button type="button" @click="stop">⏹ Stop</button>
      <span>Status: {{ status }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useAuraGraph } from './useAuraGraph';

const props = defineProps<{
  title: string;
  points: Array<{ x: string | number; y: number | null }>;
}>();

const chartRef = ref<HTMLElement | null>(null);

const { status, playOverview, stop } = useAuraGraph(chartRef, {
  data: {
    title: props.title,
    type: 'line',
    series: [
      {
        name: props.title,
        points: props.points,
      },
    ],
  },
});
</script>

<style scoped>
.accessible-chart-card {
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 24px;
}
.chart-display-area {
  width: 100%;
  height: 250px;
  background: #fdfdfd;
  display: flex;
  align-items: center;
  justify-content: center;
}
.chart-controls {
  margin-top: 12px;
  display: flex;
  gap: 8px;
  align-items: center;
}
</style>
