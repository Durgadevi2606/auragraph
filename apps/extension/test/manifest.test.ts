import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('AuraGraph Extension Manifest V3 Compliance', () => {
  const manifestPath = path.resolve(__dirname, '../public/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

  it('declares Manifest V3 specification', () => {
    expect(manifest.manifest_version).toBe(3);
  });

  it('defines valid metadata', () => {
    expect(manifest.name).toContain('AuraGraph');
    expect(manifest.version).toBe('1.0.0');
    expect(manifest.description).toBeTruthy();
  });

  it('requests required permissions only (principle of least privilege)', () => {
    expect(manifest.permissions).toContain('activeTab');
    expect(manifest.permissions).toContain('contextMenus');
    expect(manifest.permissions).toContain('storage');
    // Ensure dangerous intrusive permissions are NOT requested
    expect(manifest.permissions).not.toContain('webRequest');
    expect(manifest.permissions).not.toContain('cookies');
  });

  it('configures background service worker', () => {
    expect(manifest.background).toBeDefined();
    expect(manifest.background.service_worker).toBe('background.js');
  });

  it('configures content scripts injection across all URLs with document_idle', () => {
    expect(manifest.content_scripts).toBeInstanceOf(Array);
    expect(manifest.content_scripts.length).toBeGreaterThan(0);
    const script = manifest.content_scripts[0];
    expect(script.matches).toContain('<all_urls>');
    expect(script.js).toContain('content.js');
    expect(script.run_at).toBe('document_idle');
  });

  it('defines default action popup and icons', () => {
    expect(manifest.action).toBeDefined();
    expect(manifest.action.default_popup).toBe('popup.html');
    expect(manifest.action.default_icon).toBeDefined();
    expect(manifest.action.default_icon['16']).toBe('icons/icon-16.png');
    expect(manifest.action.default_icon['48']).toBe('icons/icon-48.png');
    expect(manifest.action.default_icon['128']).toBe('icons/icon-128.png');
  });

  it('configures global keyboard command Alt+Shift+A', () => {
    expect(manifest.commands).toBeDefined();
    expect(manifest.commands['sonify-chart']).toBeDefined();
    expect(manifest.commands['sonify-chart'].suggested_key.default).toBe('Alt+Shift+A');
  });

  it('has valid icon asset files on disk in public directory', () => {
    const icon16 = path.resolve(__dirname, '../public/icons/icon-16.png');
    const icon48 = path.resolve(__dirname, '../public/icons/icon-48.png');
    const icon128 = path.resolve(__dirname, '../public/icons/icon-128.png');
    expect(fs.existsSync(icon16)).toBe(true);
    expect(fs.existsSync(icon48)).toBe(true);
    expect(fs.existsSync(icon128)).toBe(true);
  });
});
