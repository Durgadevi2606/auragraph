/**
 * @module extension/background
 * AuraGraph Background Service Worker (Manifest V3).
 *
 * Coordinates extension badge indicators, global keyboard commands,
 * and messaging between the action popup and active tab content scripts.
 * Also handles Vision AI API requests to avoid mixed-content blocks.
 */

// Handle global keyboard command (e.g. Alt+Shift+A)
if (typeof chrome !== 'undefined' && chrome.commands) {
  chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'sonify-chart') {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) {
        chrome.tabs.sendMessage(tab.id, { type: 'SONIFY_ALL' })?.catch?.(() => {
          // Tab might not be loaded yet
        });
      }
    }
  });
}

// Handle status updates from content scripts to update extension badge
// AND handle Vision AI scan requests from content scripts
if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'AURAGRAPH_STATUS' && sender.tab?.id) {
      const tabId = sender.tab.id;
      const count = message.count || 0;
      const activeCount = message.activeCount || 0;

      if (count > 0) {
        chrome.action.setBadgeText({ tabId, text: String(count) });
        if (activeCount > 0) {
          chrome.action.setBadgeBackgroundColor({ tabId, color: '#059669' }); // Green when active
        } else {
          chrome.action.setBadgeBackgroundColor({ tabId, color: '#0284c7' }); // Blue when detected
        }
      } else {
        chrome.action.setBadgeText({ tabId, text: '' });
      }
    }

    // Handle Vision AI scan requests from content script
    // Content scripts on HTTPS pages can't fetch HTTP localhost (mixed content),
    // so the background worker performs the fetch instead.
    if (message.type === 'VISION_AI_SCAN') {
      const { proxyUrl, imageBase64, mimeType, imageUrl } = message;
      const endpoint = `${proxyUrl}/api/scan-chart`;

      fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64, mimeType, imageUrl }),
      })
        .then(async (res) => {
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            sendResponse({
              success: false,
              error: (errData as any).error || `Server responded with ${res.status}`,
            });
            return;
          }
          const json = await res.json();
          sendResponse(json);
        })
        .catch((err) => {
          sendResponse({
            success: false,
            error: `Failed to connect to Vision AI server: ${err instanceof Error ? err.message : String(err)}`,
          });
        });

      // Return true to indicate async sendResponse
      return true;
    }
  });
}

// Register right-click context menu for chart images
if (typeof chrome !== 'undefined' && chrome.contextMenus) {
  chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create({
      id: 'auragraph-sonify-image',
      title: '🎧 Sonify Chart with AuraGraph AI',
      contexts: ['image'],
    });
  });

  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId === 'auragraph-sonify-image' && tab?.id) {
      chrome.tabs.sendMessage(tab.id, {
        type: 'SONIFY_IMAGE_CLICKED',
        srcUrl: info.srcUrl,
      })?.catch?.(() => {});
    }
  });
}

