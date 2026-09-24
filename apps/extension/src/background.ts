/**
 * @module extension/background
 * AuraGraph Background Service Worker (Manifest V3).
 *
 * Coordinates extension badge indicators, global keyboard commands,
 * and messaging between the action popup and active tab content scripts.
 * Also handles Vision AI API requests to avoid mixed-content blocks.
 */

function isRestrictedUrl(url?: string): boolean {
  if (!url) return false;
  return (
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('https://chromewebstore.google.com') ||
    url.startsWith('https://chrome.google.com/webstore')
  );
}

// Handle global keyboard command (e.g. Alt+Shift+A)
if (typeof chrome !== 'undefined' && chrome.commands) {
  chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'sonify-chart') {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id && !isRestrictedUrl(tab.url)) {
          chrome.tabs.sendMessage(tab.id, { type: 'SONIFY_ALL' })?.catch?.(() => {});
        }
      } catch {
        // Tab query failed; safely ignore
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

      try {
        if (count > 0) {
          chrome.action.setBadgeText({ tabId, text: String(count) });
          if (activeCount > 0) {
            chrome.action.setBadgeBackgroundColor({ tabId, color: '#059669' });
          } else {
            chrome.action.setBadgeBackgroundColor({ tabId, color: '#0284c7' });
          }
        } else {
          chrome.action.setBadgeText({ tabId, text: '' });
        }
      } catch {
        // Ignore badge update failure on closed tab
      }

      sendResponse({ received: true });
      return false;
    }

    // Handle Vision AI scan requests from content script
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

    return false;
  });
}

// Register right-click context menu for chart images
if (typeof chrome !== 'undefined' && chrome.contextMenus) {
  chrome.runtime.onInstalled.addListener(() => {
    try {
      if (typeof chrome.contextMenus.removeAll === 'function') {
        chrome.contextMenus.removeAll(() => {
          if (chrome.runtime?.lastError) {}
          chrome.contextMenus.create({
            id: 'auragraph-sonify-image',
            title: '🎧 Sonify Chart with AuraGraph AI',
            contexts: ['image'],
          });
        });
      } else {
        chrome.contextMenus.create({
          id: 'auragraph-sonify-image',
          title: '🎧 Sonify Chart with AuraGraph AI',
          contexts: ['image'],
        });
      }
    } catch {
      // Ignore
    }
  });

  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'auragraph-sonify-image' && tab?.id && !isRestrictedUrl(tab.url)) {
      chrome.tabs.sendMessage(tab.id, {
        type: 'SONIFY_IMAGE_CLICKED',
        srcUrl: info.srcUrl,
      })?.catch?.(() => {});
    }
  });
}


