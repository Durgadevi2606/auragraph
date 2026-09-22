/**
 * @module examples/react/AccessibleChart
 * Example React component demonstrating sonified accessible chart integration (AG-77).
 */

import React, { useRef } from 'react';
import { useAuraGraph } from './useAuraGraph.js';

interface ChartProps {
  title: string;
  data: Array<{ x: string | number; y: number | null }>;
}

export const AccessibleChart: React.FC<ChartProps> = ({ title, data }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const { instance, status, playOverview, stop } = useAuraGraph(containerRef, {
    data: {
      title,
      type: 'line',
      series: [
        {
          name: title,
          points: data,
        },
      ],
    },
  });

  return (
    <div className="accessible-chart-wrapper" style={{ border: '1px solid #ccc', padding: 16 }}>
      <h3>{title}</h3>
      <div
        ref={containerRef}
        style={{ width: '100%', height: 250, background: '#f9f9f9', position: 'relative' }}
        tabIndex={0}
      >
        {/* Sighted rendering canvas or SVG */}
        <p style={{ textAlign: 'center', paddingTop: 100 }}>Interactive Chart Area</p>
      </div>

      <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
        <button type="button" onClick={playOverview}>
          ▶ Play Audio Overview
        </button>
        <button type="button" onClick={stop}>
          ⏹ Stop
        </button>
        <span>Status: {status}</span>
      </div>
    </div>
  );
};
