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
            titleColor: '#F2619C',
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
            borderColor: '#F2619C',
            backgroundColor: 'rgba(242, 97, 156, 0.15)',
            fill: true,
            tension: 0.35,
            yAxisID: 'yRain',
            pointRadius: 4,
          },
          {
            label: 'Temperature (°C)',
            data: temps,
            borderColor: '#EDE986',
            backgroundColor: 'rgba(237, 233, 134, 0.1)',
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
              color: '#F2619C',
              callback: (val) => `${val} mm`,
            },
          },
          yTemp: {
            type: 'linear',
            position: 'right',
            grid: { drawOnChartArea: false },
            ticks: {
              color: '#EDE986',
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

  // 4. Pathway 2: Vision AI Image Sonifier (Authentic Gemini 3.5 Flash)
  const fileInput = document.getElementById('image-file-input') as HTMLInputElement | null;
  const btnChoose = document.getElementById('btn-choose-file');
  const btnSample = document.getElementById('btn-load-sample');
  const previewContainer = document.getElementById('image-preview-container');
  const previewImg = document.getElementById('image-preview') as HTMLImageElement | null;
  const btnScan = document.getElementById('btn-scan-image') as HTMLButtonElement | null;
  const statusEl = document.getElementById('ai-status');

  let currentBase64 = '';
  let attachedAiInstance: any = null;

  btnChoose?.addEventListener('click', () => fileInput?.click());

  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      currentBase64 = (e.target?.result as string) || '';
      if (previewImg && previewContainer) {
        previewImg.src = currentBase64;
        previewContainer.style.display = 'block';
        if (statusEl) {
          statusEl.textContent = `Image loaded: ${file.name} (${Math.round(file.size / 1024)} KB). Ready for Gemini AI extraction!`;
        }
      }
    };
    reader.readAsDataURL(file);
  });

  btnSample?.addEventListener('click', () => {
    // Draw a sample banking reserves chart onto a canvas and use its data URL
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('US Commercial Banking: Non-Performing Loans (%)', 30, 40);

      // Grid lines & axes
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      for (let y = 80; y <= 300; y += 50) {
        ctx.beginPath();
        ctx.moveTo(60, y);
        ctx.lineTo(580, y);
        ctx.stroke();
      }

      // Curve
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 4;
      ctx.beginPath();
      const points = [
        [80, 260],
        [160, 240],
        [240, 200],
        [320, 110], // Peak
        [400, 150],
        [480, 220],
        [560, 250],
      ];
      points.forEach(([x, y], idx) => {
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Data markers
      ctx.fillStyle = '#F2619C';
      points.forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
      });

      // Axis labels
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px sans-serif';
      const years = ['2018', '2019', '2020', '2021', '2022', '2023', '2024'];
      years.forEach((yr, idx) => {
        ctx.fillText(yr, 70 + idx * 80, 330);
      });

      currentBase64 = canvas.toDataURL('image/png');
      if (previewImg && previewContainer) {
        previewImg.src = currentBase64;
        previewContainer.style.display = 'block';
        if (statusEl) {
          statusEl.textContent = 'Sample Banking NPL Chart loaded! Click "Scan & Sonify with Gemini AI" to run Gemini 3.5 Flash.';
        }
      }
    }
  });

  btnScan?.addEventListener('click', async () => {
    if (!currentBase64 || !btnScan) return;
    btnScan.disabled = true;
    btnScan.textContent = '⏳ Scanning with Gemini 3.5 Flash...';
    if (statusEl) {
      statusEl.innerHTML = '<span style="color: #fde047;">Communicating with Google Gemini 3.5 Flash... extracting chart curves and numerical series...</span>';
    }

    try {
      const res = await fetch('/api/scan-chart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: currentBase64 }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }

      if (statusEl) {
        const ptCount = json.data?.series?.[0]?.points?.length || 0;
        statusEl.innerHTML = `<span style="color: #4ade80;">✅ Extracted: <strong>${json.data.title || 'Chart'}</strong> (${ptCount} data points). AuraGraph audio attached below! Press <strong>Space</strong> to listen!</span>`;
      }

      if (attachedAiInstance) {
        try {
          attachedAiInstance.destroy();
        } catch {
          // Ignore
        }
      }

      if (previewImg) {
        attachedAiInstance = AuraGraph.attach(previewImg, { data: json.data });
        attachControls(attachedAiInstance);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (statusEl) {
        statusEl.innerHTML = `<span style="color: #f87171;">⚠️ AI scan failed: ${msg}</span>`;
      }
    } finally {
      if (btnScan) {
        btnScan.disabled = false;
        btnScan.textContent = '✨ Scan & Sonify with Gemini AI';
      }
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPlayground);
} else {
  initPlayground();
}

