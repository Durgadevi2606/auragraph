import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('AuraGraph Action Popup Controller', () => {
  const popupHtml = fs.readFileSync(path.resolve(__dirname, '../public/popup.html'), 'utf-8');

  let mockStorageData: Record<string, any> = {};
  const mockTabs = {
    query: vi.fn(),
    sendMessage: vi.fn(),
  };
  const mockStorage = {
    local: {
      get: vi.fn((keys: string[], cb?: (res: any) => void) => {
        const result: Record<string, any> = {};
        for (const k of keys) {
          if (k in mockStorageData) result[k] = mockStorageData[k];
        }
        if (cb) cb(result);
        return Promise.resolve(result);
      }),
      set: vi.fn((items: Record<string, any>, cb?: () => void) => {
        Object.assign(mockStorageData, items);
        if (cb) cb();
        return Promise.resolve();
      }),
    },
  };

  beforeEach(() => {
    mockStorageData = { proxyUrl: 'http://localhost:8787' };
    mockTabs.query.mockReset().mockResolvedValue([{ id: 10 }]);
    mockTabs.sendMessage.mockReset().mockResolvedValue({ count: 2, activeCount: 1 });

    (globalThis as any).chrome = {
      tabs: mockTabs,
      storage: mockStorage,
    };

    // Load popup HTML into DOM (strip script tags to avoid happy-dom fetch warnings)
    document.body.innerHTML = popupHtml.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('contains essential accessibility and control elements', () => {
    expect(document.getElementById('detected-count')).not.toBeNull();
    expect(document.getElementById('status-label')).not.toBeNull();
    expect(document.getElementById('btn-sonify-all')).not.toBeNull();
    expect(document.getElementById('btn-rescan')).not.toBeNull();
    expect(document.getElementById('proxy-url')).not.toBeNull();
    expect(document.getElementById('btn-save-proxy')).not.toBeNull();
  });

  it('updates page status and detected chart count on popup load', async () => {
    // Import and initialize popup script
    await import('../src/popup');
    // Dispatch DOMContentLoaded
    document.dispatchEvent(new Event('DOMContentLoaded'));

    // Allow promise ticks to settle
    await new Promise((r) => setTimeout(r, 50));

    expect(mockTabs.query).toHaveBeenCalledWith({ active: true, currentWindow: true });
    expect(mockTabs.sendMessage).toHaveBeenCalledWith(10, { type: 'GET_PAGE_STATUS' });

    const countEl = document.getElementById('detected-count');
    const labelEl = document.getElementById('status-label');

    expect(countEl?.textContent).toBe('2');
    expect(labelEl?.textContent).toBe('1 of 2 active');
  });

  it('sends SONIFY_ALL message when Sonify All button is clicked', async () => {
    await import('../src/popup');
    document.dispatchEvent(new Event('DOMContentLoaded'));
    await new Promise((r) => setTimeout(r, 50));

    const btn = document.getElementById('btn-sonify-all');
    btn?.click();
    await new Promise((r) => setTimeout(r, 50));

    expect(mockTabs.sendMessage).toHaveBeenCalledWith(10, { type: 'SONIFY_ALL' });
  });

  it('sends SCAN_NOW message when Rescan button is clicked', async () => {
    await import('../src/popup');
    document.dispatchEvent(new Event('DOMContentLoaded'));
    await new Promise((r) => setTimeout(r, 50));

    const btn = document.getElementById('btn-rescan');
    btn?.click();
    await new Promise((r) => setTimeout(r, 50));

    expect(mockTabs.sendMessage).toHaveBeenCalledWith(10, { type: 'SCAN_NOW' });
  });

  it('saves new Vision AI Proxy URL to chrome.storage.local', async () => {
    await import('../src/popup');
    document.dispatchEvent(new Event('DOMContentLoaded'));
    await new Promise((r) => setTimeout(r, 50));

    const input = document.getElementById('proxy-url') as HTMLInputElement;
    const saveBtn = document.getElementById('btn-save-proxy') as HTMLButtonElement;

    input.value = 'https://ai-proxy.auragraph.dev';
    saveBtn.click();
    await new Promise((r) => setTimeout(r, 50));

    expect(mockStorage.local.set).toHaveBeenCalledWith(
      { proxyUrl: 'https://ai-proxy.auragraph.dev' },
      expect.any(Function),
    );
    expect(mockStorageData.proxyUrl).toBe('https://ai-proxy.auragraph.dev');
  });
});
