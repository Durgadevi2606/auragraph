/**
 * @module playground/main
 * Interactive demo orchestrator linking Chart.js, @auragraph/core,
 * @auragraph/adapter-chartjs, and @auragraph/ui.
 */

import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { AuraGraph } from '@auragraph/core';
import { chartjsAdapter } from '@auragraph/adapter-chartjs';
import { attachControls } from '@auragraph/ui';

import { COVID_INDIA_DATA } from './data/covid-india.js';
import { INDIA_CLIMATE_DATA } from './data/india-weather.js';

// 1. Register Chart.js Modules
Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Title,
  Tooltip,
  Legend,
  Filler,
);

// 2. Register AuraGraph Adapter
AuraGraph.register(chartjsAdapter);

function initPlayground(): void {
  // 3. Render COVID-19 Chart
  const covidCanvas = document.getElementById('covid-chart') as HTMLCanvasElement;

  if (covidCanvas) {
    const dates = COVID_INDIA_DATA.map((d) => d.date);
    const cases = COVID_INDIA_DATA.map((d) => d.cases);
    const recoveries = COVID_INDIA_DATA.map((d) => d.recoveries);

    new Chart(covidCanvas, {
      type: 'line',
      data: {
        labels: dates,
        datasets: [
          {
            label: 'Daily Cases (7-Day Avg · Thousands)',
            data: cases,
            borderColor: '#06b6d4',
            backgroundColor: 'rgba(6, 182, 212, 0.1)',
            fill: true,
            tension: 0.3,
            spanGaps: false, // Honest rendering of data gap (IR-1)
            pointRadius: 3,
            pointHoverRadius: 6,
            pointBackgroundColor: '#06b6d4',
          },
          {
            label: 'Daily Recoveries (7-Day Avg · Thousands)',
            data: recoveries,
            borderColor: '#10b981',
            backgroundColor: 'rgba(16, 185, 129, 0.05)',
            fill: true,
            tension: 0.3,
            spanGaps: false,
            pointRadius: 3,
            pointHoverRadius: 6,
            pointBackgroundColor: '#10b981',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: {
              color: '#cbd5e1',
              font: { family: 'system-ui', size: 12 },
            },
          },
          tooltip: {
            backgroundColor: 'rgba(15, 23, 42, 0.95)',
            titleColor: '#38bdf8',
            bodyColor: '#f1f5f9',
            borderColor: 'rgba(148, 163, 184, 0.3)',
            borderWidth: 1,
            padding: 10,
          },
        },
        scales: {
          x: {
            grid: { color: 'rgba(148, 163, 184, 0.08)' },
            ticks: {
              color: '#94a3b8',
              maxTicksLimit: 10,
              font: { size: 11 },
            },
          },
          y: {
            grid: { color: 'rgba(148, 163, 184, 0.08)' },
            ticks: {
              color: '#94a3b8',
              callback: (val) => `${val}K`,
              font: { size: 11 },
            },
          },
        },
      },
    });

    // Attach AuraGraph Engine and Accessible Shadow DOM UI Controls
    const covidInstance = AuraGraph.attach(covidCanvas);
    attachControls(covidInstance);

    // Wire Direct Sandbox Actions
    document.getElementById('btn-export-csv-covid')?.addEventListener('click', () => {
      const blob = covidInstance.exportCSV();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'india-covid-trajectory.csv';
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('btn-speak-summary-covid')?.addEventListener('click', () => {
      covidInstance.speakContext();
    });
  }

  // 4. Render Climatological Normals Chart (Secondary demo proving multi-instance)
  const climateCanvas = document.getElementById('climate-chart') as HTMLCanvasElement;

  if (climateCanvas) {
    const months = INDIA_CLIMATE_DATA.map((d) => d.month);
    const rainfall = INDIA_CLIMATE_DATA.map((d) => d.rainfallMm);
    const temps = INDIA_CLIMATE_DATA.map((d) => d.tempCelsius);

    new Chart(climateCanvas, {
      type: 'line',
      data: {
        labels: months,
        datasets: [
          {
            label: 'Rainfall (mm)',
            data: rainfall,
            borderColor: '#38bdf8',
            backgroundColor: 'rgba(56, 189, 248, 0.15)',
            fill: true,
            tension: 0.35,
            yAxisID: 'yRain',
            pointRadius: 4,
          },
          {
            label: 'Temperature (°C)',
            data: temps,
            borderColor: '#f59e0b',
            backgroundColor: 'rgba(245, 158, 11, 0.1)',
            fill: false,
            tension: 0.35,
            yAxisID: 'yTemp',
            pointRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: '#cbd5e1' },
          },
        },
        scales: {
          x: {
            grid: { color: 'rgba(148, 163, 184, 0.08)' },
            ticks: { color: '#94a3b8' },
          },
          yRain: {
            type: 'linear',
            position: 'left',
            grid: { color: 'rgba(148, 163, 184, 0.08)' },
            ticks: {
              color: '#38bdf8',
              callback: (val) => `${val} mm`,
            },
          },
          yTemp: {
            type: 'linear',
            position: 'right',
            grid: { drawOnChartArea: false },
            ticks: {
              color: '#f59e0b',
              callback: (val) => `${val}°C`,
            },
          },
        },
      },
    });

    const climateInstance = AuraGraph.attach(climateCanvas);
    attachControls(climateInstance);

    document.getElementById('btn-export-csv-climate')?.addEventListener('click', () => {
      const blob = climateInstance.exportCSV();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'india-climatological-normals.csv';
      a.click();
      URL.revokeObjectURL(url);
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPlayground);
} else {
  initPlayground();
}
