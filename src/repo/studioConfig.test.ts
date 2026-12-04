import { describe, it, expect } from 'vitest';
import { DEFAULT_DRAFT, buildStudioConfig, validateStudio, analyzeCompat, packageFromHost, configFingerprint, projectKind, PERMISSIONS, FEATURES } from './studioConfig';

describe('studio config', () => {
  it('lists the expanded Android permissions and native feature catalogue', () => { expect(PERMISSIONS).toHaveLength(17); expect(FEATURES).toHaveLength(23); });
  it('derives plugins, manifest entries and trusted hosts from the selection', () => {
    const c = buildStudioConfig({ ...DEFAULT_DRAFT, sourceUrl: 'https://wytebot.github.io/pothub/', features: ['biometric', 'shareSheet', 'pullToRefresh'], signInMode: 'custom_tab', permissions: ['camera', 'bluetooth'], trustedDomains: 'https://auth.example.com' });
    expect(c.plugins.map((p) => p.id)).toEqual(expect.arrayContaining(['biometric', 'share', 'browser', 'app']));
    expect(c.manifest).toContain('android.permission.USE_BIOMETRIC');
    expect(c.autowire).toEqual(expect.arrayContaining(['share', 'pullToRefresh']));
    expect(c.trusted).toEqual(['wytebot.github.io', 'auth.example.com']);
    expect(c.permissions).toEqual(['camera', 'bluetooth']);
  });
  it('includes splash and device target configuration', () => {
    const c = buildStudioConfig({ ...DEFAULT_DRAFT, splashImageUrl: 'https://cdn.example.com/splash.png', deviceTarget: 'tv' });
    expect(c.splash.imageUrl).toBe('https://cdn.example.com/splash.png');
    expect(c.deviceTarget).toBe('tv');
    expect(validateStudio({ ...DEFAULT_DRAFT, splashImageUrl: 'http://example.com/a.png' })).toMatch(/HTTPS/);
  });
  it('suggests a free-host package id', () => { expect(packageFromHost('wytebot.github.io')).toBe('app.wytebot.github'); expect(packageFromHost('www.example.com')).toBe('com.example'); });
  it('validates colors, urls and shortcuts', () => {
    expect(validateStudio(DEFAULT_DRAFT)).toBe('');
    expect(validateStudio({ ...DEFAULT_DRAFT, themeColor: 'red' })).toMatch(/Theme color/);
    expect(validateStudio({ ...DEFAULT_DRAFT, apiBaseUrl: 'http://x.com' })).toMatch(/https/);
    expect(validateStudio({ ...DEFAULT_DRAFT, shortcuts: [{ name: 'Home', path: 'home' }] })).toMatch(/shortcut/);
  });
  it('changes the fingerprint when a build setting changes', () => { expect(configFingerprint(DEFAULT_DRAFT)).not.toBe(configFingerprint({ ...DEFAULT_DRAFT, display: 'fullscreen' })); });
  it('flags blocking compatibility findings and honours a configured API base', () => {
    const files = [{ path: 'src/a.ts', content: "fetch('/api/x')\nsignInWithPopup(auth)" }];
    expect(analyzeCompat(files).status).toBe('red');
    const r = analyzeCompat(files, { apiBaseUrl: 'https://api.example.com' });
    expect(r.findings.some((f) => f.id === 'same-origin-api')).toBe(false);
    expect(analyzeCompat([]).status).toBe('amber');
  });
  it('detects project kinds', () => {
    expect(projectKind(['pubspec.yaml'], null)).toBe('flutter');
    expect(projectKind([], JSON.stringify({ scripts: { build: 'vite build' } }))).toBe('web-build');
    expect(projectKind(['capacitor.config.ts'], JSON.stringify({}))).toBe('capacitor');
  });
});
