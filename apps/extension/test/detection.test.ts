import { describe, it, expect, beforeEach, vi } from 'vitest';
import { canSonifyDom, isChartImage } from '../src/content';

describe('AuraGraph In-Page Detection & False-Positive Filtering', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  describe('Path A: Native DOM Chart Detection (canSonifyDom)', () => {
    it('detects a canvas with Chart.js instance attached', () => {
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 300;
      // Mock Chart.js instance attached to DOM element
      (canvas as unknown as { $chartjs: unknown }).$chartjs = {
        data: {
          labels: ['Q1', 'Q2', 'Q3'],
          datasets: [{ label: 'Sales', data: [10, 20, 30] }],
        },
      };
      // Mock bounding rect
      vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
        width: 400,
        height: 300,
        top: 0,
        left: 0,
        bottom: 300,
        right: 400,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      document.body.appendChild(canvas);
      expect(canSonifyDom(canvas)).toBe(true);
    });

    it('rejects a blank canvas without chart library metadata', () => {
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 300;
      vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
        width: 400,
        height: 300,
        top: 0,
        left: 0,
        bottom: 300,
        right: 400,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      document.body.appendChild(canvas);
      expect(canSonifyDom(canvas)).toBe(false);
    });

    it('detects a numeric HTML data table', () => {
      const table = document.createElement('table');
      table.innerHTML = `
        <thead>
          <tr><th>Quarter</th><th>Revenue ($M)</th></tr>
        </thead>
        <tbody>
          <tr><td>Q1</td><td>12.5</td></tr>
          <tr><td>Q2</td><td>18.2</td></tr>
          <tr><td>Q3</td><td>24.0</td></tr>
          <tr><td>Q4</td><td>31.4</td></tr>
        </tbody>
      `;
      vi.spyOn(table, 'getBoundingClientRect').mockReturnValue({
        width: 500,
        height: 250,
        top: 0,
        left: 0,
        bottom: 250,
        right: 500,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      document.body.appendChild(table);
      expect(canSonifyDom(table)).toBe(true);
    });

    it('rejects a layout or text-only table without numeric values', () => {
      const table = document.createElement('table');
      table.innerHTML = `
        <thead>
          <tr><th>Name</th><th>Role</th></tr>
        </thead>
        <tbody>
          <tr><td>Alice</td><td>Developer</td></tr>
          <tr><td>Bob</td><td>Designer</td></tr>
        </tbody>
      `;
      vi.spyOn(table, 'getBoundingClientRect').mockReturnValue({
        width: 300,
        height: 150,
        top: 0,
        left: 0,
        bottom: 150,
        right: 300,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      document.body.appendChild(table);
      expect(canSonifyDom(table)).toBe(false);
    });

    it('rejects charts inside buttons or navigation elements', () => {
      const nav = document.createElement('nav');
      const table = document.createElement('table');
      table.innerHTML = `
        <tr><td>Q1</td><td>10</td></tr>
        <tr><td>Q2</td><td>20</td></tr>
      `;
      nav.appendChild(table);
      document.body.appendChild(nav);

      expect(canSonifyDom(table)).toBe(false);
    });

    it('rejects small elements under 120x60px', () => {
      const canvas = document.createElement('canvas');
      (canvas as unknown as { $chartjs: unknown }).$chartjs = {
        data: { labels: ['A'], datasets: [{ data: [1] }] },
      };
      vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
        width: 50,
        height: 30,
        top: 0,
        left: 0,
        bottom: 30,
        right: 50,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      document.body.appendChild(canvas);
      expect(canSonifyDom(canvas)).toBe(false);
    });
  });

  describe('Path B: Raster Image Chart Detection (isChartImage)', () => {
    it('detects a substantial image with chart keywords in alt text', () => {
      const img = document.createElement('img');
      img.alt = 'US Quarterly GDP Trend Chart 2024';
      vi.spyOn(img, 'getBoundingClientRect').mockReturnValue({
        width: 480,
        height: 320,
        top: 0,
        left: 0,
        bottom: 320,
        right: 480,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      document.body.appendChild(img);
      expect(isChartImage(img)).toBe(true);
    });

    it('detects an image with chart keyword in file src', () => {
      const img = document.createElement('img');
      img.src = 'https://analytics.example.com/exports/sales_growth_plot.png';
      vi.spyOn(img, 'getBoundingClientRect').mockReturnValue({
        width: 600,
        height: 400,
        top: 0,
        left: 0,
        bottom: 400,
        right: 600,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      document.body.appendChild(img);
      expect(isChartImage(img)).toBe(true);
    });

    it('rejects avatars, profile pictures, and thumbnails', () => {
      const img = document.createElement('img');
      img.alt = 'John Doe profile avatar';
      img.className = 'avatar rounded-full';
      vi.spyOn(img, 'getBoundingClientRect').mockReturnValue({
        width: 64,
        height: 64,
        top: 0,
        left: 0,
        bottom: 64,
        right: 64,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      document.body.appendChild(img);
      expect(isChartImage(img)).toBe(false);
    });

    it('rejects images inside buttons or navigation elements', () => {
      const btn = document.createElement('button');
      const img = document.createElement('img');
      img.alt = 'Sales chart download button';
      vi.spyOn(img, 'getBoundingClientRect').mockReturnValue({
        width: 300,
        height: 200,
        top: 0,
        left: 0,
        bottom: 200,
        right: 300,
        x: 0,
        y: 0,
        toJSON: () => {},
      });
      btn.appendChild(img);
      document.body.appendChild(btn);

      expect(isChartImage(img)).toBe(false);
    });

    it('rejects non-chart photographic images without chart keywords', () => {
      const img = document.createElement('img');
      img.alt = 'Sunny beach landscape with palm trees';
      img.src = 'https://example.com/photos/beach.jpg';
      vi.spyOn(img, 'getBoundingClientRect').mockReturnValue({
        width: 800,
        height: 600,
        top: 0,
        left: 0,
        bottom: 600,
        right: 800,
        x: 0,
        y: 0,
        toJSON: () => {},
      });

      document.body.appendChild(img);
      expect(isChartImage(img)).toBe(false);
    });
  });
});
