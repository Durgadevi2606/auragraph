/**
 * @module extension/popup
 * AuraGraph Action Popup Controller.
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

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function updateStatus(): Promise<void> {
  const countEl = document.getElementById('detected-count');
  const labelEl = document.getElementById('status-label');
  const tab = await getActiveTab();

  if (!tab?.id || isRestrictedUrl(tab.url)) {
    if (countEl) countEl.textContent = '—';
    if (labelEl) labelEl.textContent = 'Open any webpage to sonify';
    return;
  }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: 'GET_PAGE_STATUS' });
    const count = response?.count ?? 0;
    const active = response?.activeCount ?? 0;

    if (countEl) countEl.textContent = String(count);
    if (labelEl) {
      if (count === 0) {
        labelEl.textContent = 'No charts found';
      } else if (active > 0) {
        labelEl.textContent = `${active} of ${count} active`;
      } else {
        labelEl.textContent = 'Ready to sonify';
      }
    }
  } catch {
    if (countEl) countEl.textContent = '0';
    if (labelEl) labelEl.textContent = 'Ready on charts';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  updateStatus();

  document.getElementById('btn-sonify-all')?.addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (!tab?.id || isRestrictedUrl(tab.url)) return;

    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'SONIFY_ALL' });
      const btn = document.getElementById('btn-sonify-all');
      if (btn) {
        btn.textContent = '✅ Charts Activated';
        setTimeout(() => {
          btn.innerHTML = `<span>🎧 Sonify All Charts</span><kbd style="color: #fff; background: rgba(255,255,255,0.2); border: none;">Alt+Shift+A</kbd>`;
        }, 2000);
      }
      updateStatus();
    } catch {
      // Ignore
    }
  });

  document.getElementById('btn-rescan')?.addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (!tab?.id || isRestrictedUrl(tab.url)) return;
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'SCAN_NOW' });
      updateStatus();
    } catch {
      // Ignore
    }
  });

  // Load saved Auto-Play Overview setting
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(['autoPlayOverview'], (data) => {
      const toggle = document.getElementById('toggle-autoplay') as HTMLInputElement;
      if (toggle) {
        toggle.checked = !!data.autoPlayOverview;
      }
    });
  }

  // Handle Auto-Play toggle change
  document.getElementById('toggle-autoplay')?.addEventListener('change', async (e) => {
    const checked = (e.target as HTMLInputElement).checked;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({ autoPlayOverview: checked });
    }
    const tab = await getActiveTab();
    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, { type: 'SET_AUTOPLAY', enabled: checked }).catch(() => {});
    }
  });

  // Load saved Vision AI Proxy URL
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(['proxyUrl'], (data) => {
      const input = document.getElementById('proxy-url') as HTMLInputElement;
      if (input && data.proxyUrl) {
        input.value = data.proxyUrl;
      }
    });
  }

  // Save Vision AI Proxy URL
  document.getElementById('btn-save-proxy')?.addEventListener('click', () => {
    const input = document.getElementById('proxy-url') as HTMLInputElement;
    const saveBtn = document.getElementById('btn-save-proxy') as HTMLButtonElement;
    if (input && typeof chrome !== 'undefined' && chrome.storage?.local) {
      const val = input.value.trim() || 'http://localhost:8787';
      chrome.storage.local.set({ proxyUrl: val }, () => {
        if (saveBtn) {
          saveBtn.textContent = 'Saved!';
          setTimeout(() => {
            saveBtn.textContent = 'Save';
          }, 1500);
        }
      });
    }
  });
});
