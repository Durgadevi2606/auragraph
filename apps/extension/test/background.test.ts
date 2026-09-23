import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('AuraGraph Background Service Worker', () => {
  let commandsListener: ((cmd: string) => Promise<void>) | null = null;
  let messageListener: ((msg: any, sender: any, sendResponse: any) => void) | null = null;
  let installListener: (() => void) | null = null;
  let contextMenuClickListener: ((info: any, tab: any) => Promise<void>) | null = null;

  const mockTabs = {
    query: vi.fn(),
    sendMessage: vi.fn(),
  };

  const mockAction = {
    setBadgeText: vi.fn(),
    setBadgeBackgroundColor: vi.fn(),
  };

  const mockContextMenus = {
    create: vi.fn(),
    onClicked: {
      addListener: vi.fn((fn) => {
        contextMenuClickListener = fn;
      }),
    },
  };

  beforeEach(async () => {
    vi.resetModules();
    commandsListener = null;
    messageListener = null;
    installListener = null;
    contextMenuClickListener = null;

    mockTabs.query.mockReset();
    mockTabs.sendMessage.mockReset().mockReturnValue(Promise.resolve());
    mockAction.setBadgeText.mockReset();
    mockAction.setBadgeBackgroundColor.mockReset();
    mockContextMenus.create.mockReset();

    // Setup global chrome mock
    (globalThis as any).chrome = {
      commands: {
        onCommand: {
          addListener: vi.fn((fn) => {
            commandsListener = fn;
          }),
        },
      },
      runtime: {
        onInstalled: {
          addListener: vi.fn((fn) => {
            installListener = fn;
          }),
        },
        onMessage: {
          addListener: vi.fn((fn) => {
            messageListener = fn;
          }),
        },
      },
      tabs: mockTabs,
      action: mockAction,
      contextMenus: mockContextMenus,
    };

    // Load background script
    await import('../src/background');
  });

  it('registers context menu item on extension installation', () => {
    expect(installListener).toBeTypeOf('function');
    installListener!();

    expect(mockContextMenus.create).toHaveBeenCalledWith({
      id: 'auragraph-sonify-image',
      title: '🎧 Sonify Chart with AuraGraph AI',
      contexts: ['image'],
    });
  });

  it('sends SONIFY_IMAGE_CLICKED to active tab when context menu is clicked', async () => {
    expect(contextMenuClickListener).toBeTypeOf('function');

    await contextMenuClickListener!(
      { menuItemId: 'auragraph-sonify-image', srcUrl: 'https://example.com/chart.png' },
      { id: 101 },
    );

    expect(mockTabs.sendMessage).toHaveBeenCalledWith(101, {
      type: 'SONIFY_IMAGE_CLICKED',
      srcUrl: 'https://example.com/chart.png',
    });
  });

  it('updates extension action badge with detected chart count and active state', () => {
    expect(messageListener).toBeTypeOf('function');

    // Case 1: Detected 3 charts, 0 active -> Blue badge
    messageListener!(
      { type: 'AURAGRAPH_STATUS', count: 3, activeCount: 0 },
      { tab: { id: 42 } },
      vi.fn(),
    );
    expect(mockAction.setBadgeText).toHaveBeenCalledWith({ tabId: 42, text: '3' });
    expect(mockAction.setBadgeBackgroundColor).toHaveBeenCalledWith({ tabId: 42, color: '#0284c7' });

    // Case 2: Detected 3 charts, 1 active -> Green badge
    messageListener!(
      { type: 'AURAGRAPH_STATUS', count: 3, activeCount: 1 },
      { tab: { id: 42 } },
      vi.fn(),
    );
    expect(mockAction.setBadgeText).toHaveBeenCalledWith({ tabId: 42, text: '3' });
    expect(mockAction.setBadgeBackgroundColor).toHaveBeenCalledWith({ tabId: 42, color: '#059669' });

    // Case 3: 0 charts -> Clear badge
    messageListener!(
      { type: 'AURAGRAPH_STATUS', count: 0, activeCount: 0 },
      { tab: { id: 42 } },
      vi.fn(),
    );
    expect(mockAction.setBadgeText).toHaveBeenCalledWith({ tabId: 42, text: '' });
  });

  it('handles sonify-chart keyboard command and broadcasts to active tab', async () => {
    expect(commandsListener).toBeTypeOf('function');
    mockTabs.query.mockResolvedValueOnce([{ id: 777 }]);

    await commandsListener!('sonify-chart');

    expect(mockTabs.query).toHaveBeenCalledWith({ active: true, currentWindow: true });
    expect(mockTabs.sendMessage).toHaveBeenCalledWith(777, { type: 'SONIFY_ALL' });
  });
});
