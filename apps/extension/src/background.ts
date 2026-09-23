/**
 * @module extension/background
 * AuraGraph Background Service Worker (Manifest V3).
 *
 * Coordinates extension badge indicators, global keyboard commands,
 * and messaging between the action popup and active tab content scripts.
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
if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender) => {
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
