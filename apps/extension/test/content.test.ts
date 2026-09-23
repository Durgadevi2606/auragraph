import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  mountBadge,
  activateDomChart,
  sonifyImageWithAi,
  detectedItems,
  getProxyUrl,
  DEFAULT_PROXY_URL,
} from '../src/content';

describe('AuraGraph In-Page Badge & A11y Lifecycle', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.head.innerHTML = '';
    detectedItems.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('mounts a sonify badge on a native DOM chart element with correct ARIA attributes', () => {
    const container = document.createElement('div');
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 300;
    container.appendChild(canvas);
    document.body.appendChild(container);

    mountBadge(canvas, false);

    expect(detectedItems.has(canvas)).toBe(true);
    const badgeContainer = container.querySelector('.auragraph-badge-container');
    expect(badgeContainer).not.toBeNull();

    const badgeBtn = badgeContainer?.querySelector('button');
    expect(badgeBtn).not.toBeNull();
    expect(badgeBtn?.getAttribute('type')).toBe('button');
    expect(badgeBtn?.getAttribute('aria-label')).toBe('Sonify this chart with AuraGraph');
    expect(badgeBtn?.textContent).toContain('Sonify Chart');
    expect(container.classList.contains('auragraph-relative-parent')).toBe(true);
  });

  it('mounts an AI-specialized badge on a raster image chart', () => {
    const container = document.createElement('div');
    const img = document.createElement('img');
    img.alt = 'US Inflation Rate Chart';
    container.appendChild(img);
    document.body.appendChild(container);

    mountBadge(img, true);

    expect(detectedItems.has(img)).toBe(true);
    const badgeBtn = container.querySelector('.auragraph-sonify-badge');
    expect(badgeBtn?.classList.contains('ai-badge')).toBe(true);
    expect(badgeBtn?.getAttribute('aria-label')).toBe('Sonify this chart image with Vision AI');
    expect(badgeBtn?.textContent).toContain('Sonify Image (AI)');
  });

  it('activates DOM chart and dispatches assertive screen reader announcement', () => {
    const container = document.createElement('div');
    const table = document.createElement('table');
    table.innerHTML = `
      <thead><tr><th>Month</th><th>Sales</th></tr></thead>
      <tbody><tr><td>Jan</td><td>100</td></tr><tr><td>Feb</td><td>200</td></tr></tbody>
    `;
    container.appendChild(table);
    document.body.appendChild(container);

    mountBadge(table, false);
    const entry = detectedItems.get(table)!;
    expect(entry).toBeDefined();

    activateDomChart(entry);

    expect(entry.instance).not.toBeNull();
    expect(entry.badge.classList.contains('active')).toBe(true);
    expect(entry.badge.getAttribute('aria-pressed')).toBe('true');
    expect(entry.badge.textContent).toContain('Active · Press Space');

    // Check ARIA live assertive alert
    const srAlert = document.body.querySelector('[role="alert"][aria-live="assertive"]');
    expect(srAlert).not.toBeNull();
    expect(srAlert?.textContent).toContain('AuraGraph attached to chart');
  });

  it('handles Vision AI scan success and attaches instance', async () => {
    const container = document.createElement('div');
    const img = document.createElement('img');
    img.alt = 'Stock Price Chart';
    img.src = 'https://example.com/chart.png';
    container.appendChild(img);
    document.body.appendChild(container);

    mountBadge(img, true);
    const entry = detectedItems.get(img)!;

    // Mock successful Vision AI proxy response
    const mockChartData = {
      title: 'Stock Price Trend',
      type: 'line',
      xAxis: { label: 'Time' },
      yAxis: { label: 'USD' },
      series: [
        {
          name: 'AAPL',
          points: [
            { x: '10:00', y: 150 },
            { x: '11:00', y: 155 },
          ],
        },
      ],
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, data: mockChartData }),
    } as Response);

    await sonifyImageWithAi(entry);

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/scan-chart'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(entry.instance).not.toBeNull();
    expect(entry.badge.classList.contains('active')).toBe(true);
    expect(entry.badge.textContent).toContain('AI Active · Press Space');

    // Screen reader announced extracted chart title
    const srAlert = document.body.querySelector('[role="alert"][aria-live="assertive"]');
    expect(srAlert?.textContent).toContain('Stock Price Trend');
  });

  it('handles Vision AI proxy error gracefully without crashing page', async () => {
    const container = document.createElement('div');
    const img = document.createElement('img');
    img.alt = 'Broken Chart';
    container.appendChild(img);
    document.body.appendChild(container);

    mountBadge(img, true);
    const entry = detectedItems.get(img)!;

    // Mock proxy server 500 error
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ error: 'Proxy server unavailable' }),
    } as Response);

    await sonifyImageWithAi(entry);

    expect(entry.instance).toBeNull();
    expect(entry.badge.classList.contains('loading')).toBe(false);
    expect(entry.badge.textContent).toContain('AI Scan Failed');
  });

  it('falls back to default proxy URL when chrome storage is unavailable', async () => {
    const url = await getProxyUrl();
    expect(url).toBe(DEFAULT_PROXY_URL);
  });
});
