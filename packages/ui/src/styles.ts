/**
 * @module ui/styles
 * Shadow DOM CSS stylesheets for AuraGraph UI controls and dialogs.
 * Ensures isolation from host styles while delivering premium aesthetics (ADR-004).
 */

export const UI_STYLES = /* css */ `
:host {
  display: block;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  color: #f8fafc;
  line-height: 1.5;
  box-sizing: border-box;
}

*, *::before, *::after {
  box-sizing: inherit;
}

/* ── Control Bar Container ── */
.ag-bar {
  margin-top: 12px;
  background: rgba(22, 16, 26, 0.94);
  border: 1px solid rgba(242, 97, 156, 0.28);
  border-radius: 12px;
  padding: 12px 16px;
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.45), 0 0 16px rgba(242, 97, 156, 0.12);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* ── Top Header ── */
.ag-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid rgba(242, 97, 156, 0.18);
  padding-bottom: 8px;
}

.ag-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: #F2619C;
  text-shadow: 0 0 12px rgba(242, 97, 156, 0.35);
}

.ag-brand svg {
  width: 18px;
  height: 18px;
  fill: currentColor;
}

.ag-header-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* ── Button Styles ── */
.ag-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: #1e293b;
  color: #f1f5f9;
  border: 1px solid rgba(148, 163, 184, 0.24);
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  min-height: 36px;
  min-width: 36px;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);
  user-select: none;
}

.ag-btn:hover {
  background: #334155;
  border-color: rgba(242, 97, 156, 0.4);
  color: #ffffff;
  transform: translateY(-1px);
}

.ag-btn:active {
  transform: translateY(0);
  background: #0f172a;
}

.ag-btn:focus-visible {
  outline: 2px solid #F2619C;
  outline-offset: 2px;
}

.ag-btn-primary {
  background: linear-gradient(135deg, #F2619C 0%, #D83B7D 100%);
  border: none;
  color: #ffffff;
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(242, 97, 156, 0.4);
}

.ag-btn-primary:hover {
  filter: brightness(1.1);
  box-shadow: 0 4px 16px rgba(242, 97, 156, 0.6);
}

.ag-btn-danger {
  background: #3f1d24;
  border-color: #991b1b;
  color: #fca5a5;
}

.ag-btn-danger:hover {
  background: #7f1d1d;
  color: #ffffff;
}

.ag-btn-secondary {
  background: linear-gradient(135deg, #E7BEF8 0%, #D49DEB 100%);
  border: none;
  color: #3b0764;
  font-weight: 700;
  box-shadow: 0 2px 8px rgba(231, 190, 248, 0.35);
}

.ag-btn-secondary:hover {
  filter: brightness(1.08);
  box-shadow: 0 4px 14px rgba(231, 190, 248, 0.5);
}

.ag-btn-details {
  background: linear-gradient(135deg, #93ABD9 0%, #7693C9 100%) !important;
  border: none !important;
  color: #0f172a !important;
  font-weight: 700 !important;
  box-shadow: 0 2px 8px rgba(147, 171, 217, 0.35) !important;
}

.ag-btn-details:hover {
  filter: brightness(1.08) !important;
  box-shadow: 0 4px 14px rgba(147, 171, 217, 0.5) !important;
}

.ag-btn-icon {
  padding: 6px;
  border-radius: 6px;
  color: #d8b4e2;
}

.ag-btn-icon:hover {
  color: #f8fafc;
}

.ag-btn-pill {
  border-radius: 9999px;
  padding: 4px 10px;
  font-size: 12px;
}

.ag-btn-pill.active {
  background: #F2619C;
  border-color: #F2619C;
  color: #ffffff;
  box-shadow: 0 0 10px rgba(242, 97, 156, 0.45);
}

.ag-btn-autoplay {
  background: #1e293b;
  color: #d8b4e2;
  border-color: rgba(231, 190, 248, 0.3);
  font-weight: 600;
}

.ag-btn-autoplay:hover {
  background: #334155;
  color: #f1f5f9;
}

.ag-btn-autoplay.active {
  background: rgba(242, 97, 156, 0.22);
  color: #F2619C;
  border-color: #F2619C;
  box-shadow: 0 0 10px rgba(242, 97, 156, 0.35);
}

/* ── Main Toolbar Row ── */
.ag-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

/* ── Series Filter Bar ── */
.ag-series-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 4px 0;
}

.ag-series-label {
  font-size: 12px;
  color: #94a3b8;
  font-weight: 500;
  margin-right: 4px;
}

/* ── Speed Controls ── */
.ag-speed-group {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  font-size: 12px;
  color: #cbd5e1;
}

.ag-speed-label {
  font-weight: 500;
}

.ag-speed-slider {
  -webkit-appearance: none;
  appearance: none;
  width: 90px;
  height: 6px;
  background: #334155;
  border-radius: 3px;
  outline: none;
  cursor: pointer;
}

.ag-speed-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #F2619C;
  cursor: pointer;
  transition: transform 0.1s;
}

.ag-speed-slider::-webkit-slider-thumb:hover {
  transform: scale(1.2);
}

.ag-speed-slider:focus-visible {
  outline: 2px solid #F2619C;
  outline-offset: 2px;
}

.ag-speed-badge {
  background: #0f172a;
  border: 1px solid rgba(242, 97, 156, 0.28);
  border-radius: 4px;
  padding: 2px 6px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  min-width: 42px;
  text-align: center;
  color: #EDE986;
}

/* ── Announcement Mirror & Status Bar ── */
.ag-mirror {
  background: rgba(15, 23, 42, 0.7);
  border: 1px solid rgba(242, 97, 156, 0.18);
  border-radius: 8px;
  padding: 8px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  min-height: 38px;
}

.ag-mirror-text {
  color: #e2e8f0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

.ag-mirror-text strong {
  color: #EDE986;
}

.ag-provenance-badge {
  font-size: 11px;
  color: #94a3b8;
  background: rgba(30, 41, 59, 0.8);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 4px;
  padding: 2px 6px;
  white-space: nowrap;
}

/* ── Mobile Gesture Hint ── */
.ag-mobile-hint {
  display: none;
  font-size: 11px;
  color: #94a3b8;
  text-align: center;
  padding: 6px 0 0;
  line-height: 1.6;
}

.ag-mobile-hint strong {
  color: #F2619C;
}

/* ── Modal Dialogs ── */
.ag-dialog-backdrop {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 999999;
  padding: 16px;
}

.ag-dialog {
  background: #0f172a;
  border: 1px solid rgba(242, 97, 156, 0.25);
  border-radius: 16px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.7);
  max-width: 520px;
  width: 100%;
  max-height: 85vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.ag-dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid rgba(242, 97, 156, 0.18);
}

.ag-dialog-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: #f8fafc;
}

.ag-dialog-body {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.ag-dialog-footer {
  padding: 14px 20px;
  border-top: 1px solid rgba(242, 97, 156, 0.18);
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  background: rgba(15, 23, 42, 0.4);
}

/* Form controls in Settings */
.ag-form-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ag-form-label {
  font-size: 13px;
  font-weight: 600;
  color: #cbd5e1;
}

.ag-form-desc {
  font-size: 11px;
  color: #94a3b8;
  margin-top: -2px;
}

.ag-form-control {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ag-select {
  background: #1e293b;
  color: #f8fafc;
  border: 1px solid rgba(148, 163, 184, 0.3);
  border-radius: 6px;
  padding: 8px 12px;
  font-size: 13px;
  width: 100%;
  cursor: pointer;
}

.ag-select:focus-visible {
  outline: 2px solid #F2619C;
  outline-offset: 2px;
}

.ag-checkbox-label {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  font-size: 13px;
  color: #e2e8f0;
}

.ag-checkbox {
  width: 18px;
  height: 18px;
  accent-color: #F2619C;
  cursor: pointer;
}

/* Shortcut Table in Help Dialog */
.ag-shortcuts-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.ag-shortcuts-table th {
  text-align: left;
  padding: 8px 10px;
  color: #94a3b8;
  font-weight: 600;
  border-bottom: 1px solid rgba(148, 163, 184, 0.15);
}

.ag-shortcuts-table td {
  padding: 8px 10px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.08);
  color: #e2e8f0;
}

.ag-kbd {
  display: inline-block;
  background: #1e293b;
  border: 1px solid rgba(231, 190, 248, 0.3);
  border-radius: 4px;
  padding: 2px 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  color: #E7BEF8;
}

/* ══════════════════════════════════════════════ */
/* ── MOBILE RESPONSIVE DESIGN ── */
/* ══════════════════════════════════════════════ */

/* Tablets and large phones */
@media (max-width: 768px) {
  .ag-bar {
    padding: 10px 12px;
    gap: 8px;
    border-radius: 10px;
  }

  .ag-toolbar {
    gap: 6px;
  }

  .ag-btn {
    min-height: 44px; /* Apple HIG minimum touch target */
    min-width: 44px;
    padding: 8px 14px;
    font-size: 14px;
    border-radius: 10px;
  }

  .ag-btn-primary,
  .ag-btn-secondary {
    flex: 1;
    justify-content: center;
  }

  .ag-speed-group {
    width: 100%;
    margin-left: 0;
    justify-content: center;
  }

  .ag-speed-slider {
    width: 120px;
    height: 8px;
  }

  .ag-speed-slider::-webkit-slider-thumb {
    width: 22px;
    height: 22px;
  }

  .ag-mirror-text {
    white-space: normal;
    font-size: 12px;
  }

  .ag-mobile-hint {
    display: block;
  }
}

/* Small phones */
@media (max-width: 480px) {
  .ag-bar {
    padding: 8px;
    gap: 6px;
    margin-top: 8px;
    border-radius: 8px;
  }

  .ag-header {
    padding-bottom: 6px;
  }

  .ag-brand {
    font-size: 12px;
  }

  .ag-toolbar {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 6px;
  }

  .ag-btn {
    min-height: 48px;
    font-size: 13px;
    padding: 10px 8px;
  }

  .ag-btn-prev,
  .ag-btn-next {
    grid-column: span 1;
  }

  .ag-btn-table {
    grid-column: span 1;
  }

  .ag-series-bar {
    gap: 4px;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    padding: 4px 0;
  }

  .ag-series-bar::-webkit-scrollbar {
    display: none;
  }

  .ag-btn-pill {
    flex-shrink: 0;
    min-height: 36px;
    padding: 6px 12px;
    font-size: 12px;
  }

  .ag-speed-group {
    padding: 4px 0;
  }

  .ag-mirror {
    flex-direction: column;
    gap: 6px;
    padding: 6px 10px;
  }

  .ag-provenance-badge {
    align-self: flex-end;
  }
}

/* Touch device detection — larger hit targets */
@media (pointer: coarse) {
  .ag-btn {
    min-height: 48px;
    min-width: 48px;
    padding: 10px 16px;
  }

  .ag-btn-icon {
    min-height: 44px;
    min-width: 44px;
    padding: 10px;
  }

  .ag-speed-slider::-webkit-slider-thumb {
    width: 24px;
    height: 24px;
  }

  .ag-mobile-hint {
    display: block;
  }
}
`;

