import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
describe('native GitHub OAuth callback wiring', () => {
  it('uses signed native marker and app scheme redirect', () => {
    const server = read('../server/src/index.ts');
    expect(server).toContain("url.searchParams.get('native') === '1'");
    expect(server).toContain('app.pothubself.vercel://oauth/github');
    expect(server).toContain('pending?.native');
  });
  it('uses Capacitor browser and app URL callback events', () => {
    const codelab = read('../src/pages/Codelab.tsx');
    const platform = read('../src/platform/index.ts');
    expect(codelab).toContain("native?'?native=1':''");
    expect(codelab).toContain("import('@capacitor/browser')");
    expect(codelab).toContain('monygist:github-oauth-callback');
    expect(platform).toContain("App.addListener('appUrlOpen'");
    expect(platform).toContain('App.getLaunchUrl()');
  });
  it('patches generated Android manifest with matching scheme', () => {
    const script = read('../scripts/patch-native-oauth-manifest.mjs');
    expect(script).toContain('app.pothubself.vercel');
    expect(script).toContain('android:path="/github"');
    expect(read('../package.json')).toContain('patch-native-oauth-manifest.mjs');
  });
});
