import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { getTree, readFile, github, commitFiles, listGithubRepoSecrets, type Repo } from '../repo/github';
import {
  PERMISSIONS, FEATURES, PLUGINS, BRIDGE_ORDER, LINK_PRESETS, LINK_MODES, SIGN_IN_MODES, DISPLAYS, ORIENTATIONS, MIN_SDKS, OUTPUTS,
  analyzeCompat, isAnalyzable, projectKind, supportsNativePlugins, packageFromHost, schemeFromPackage, configFingerprint, buildStudioConfig, HEX,
  type StudioDraft, type CompatReport, type ProjectKind, type LinkMode, type PermissionKey,
} from '../repo/studioConfig';
import { INTEGRATIONS, integrationState, installIntegration, integrationPath, type IntegrationState } from '../repo/studioIntegrations';
import { ANDROID_WORKFLOW_FILE } from '../repo/androidBuild';

type Manifest = { name?: string; short_name?: string; start_url?: string; scope?: string; display?: string; orientation?: string; theme_color?: string; background_color?: string; icons?: { src: string; sizes?: string; purpose?: string }[] };
type Finding = { ok: boolean; text: string };
type Inspection = {
  branch: string; commit: string; workflow: boolean; signing: 'Your key' | 'Default key'; kind: ProjectKind; findings: Finding[];
  manifest: Manifest | null; manifestFound: boolean; serviceWorker: boolean; assetLinks: boolean | null; iconUrl: string; maskable: boolean; hasIcon: boolean; scope: string; startUrl: string;
};
type Props = {
  token: string; repos: Repo[]; selected: Repo | null; onSelectRepo: (r: Repo) => void; onNew: () => void;
  draft: StudioDraft; setDraft: (f: (d: StudioDraft) => StudioDraft) => void;
  busy: boolean; error: string; errorRef: RefObject<HTMLDivElement>; onBuild: () => void; compat: CompatReport | null; setCompat: (r: CompatReport | null) => void;
};

const Card = ({ title, icon, tag, children }: { title: string; icon?: string; tag?: string; children: ReactNode }) => <section className="panel forge-studio-card studio-card"><div className="studio-card-head"><h2><span aria-hidden="true">{icon}</span> {title}</h2>{tag && <span className="studio-tag">{tag}</span>}</div>{children}</section>;
const More = ({ label, children, open }: { label: string; children: ReactNode; open?: boolean }) => <details className="studio-more" open={open}><summary>{label}</summary><div className="studio-more-body">{children}</div></details>;
const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => <label className="studio-field"><span>{label}{hint && <em> ({hint})</em>}</span>{children}</label>;
const pool = async <T,>(items: string[], size: number, fn: (x: string) => Promise<T>): Promise<T[]> => { const out: T[] = []; let i = 0; await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length) { const n = items[i++]; out.push(await fn(n)); } })); return out; };
const enc = encodeURIComponent;

export function ForgeStudio(p: Props) {
  const { token, repos, selected, draft, setDraft } = p;
  const [info, setInfo] = useState<Inspection | null>(null);
  const [scanBusy, setScanBusy] = useState(false); const [scanMsg, setScanMsg] = useState(''); const [scanErr, setScanErr] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false); const [pickerQ, setPickerQ] = useState('');
  const [intState, setIntState] = useState<IntegrationState | 'unknown'>('unknown'); const [intBusy, setIntBusy] = useState(false); const [intMsg, setIntMsg] = useState('');
  const scanId = useRef(0);
  const set = <K extends keyof StudioDraft>(k: K, v: StudioDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  useEffect(() => { if (draft.output !== 'apk') set('output', 'apk'); }, [draft.output]);
  const toggle = <T,>(list: T[], v: T, on: boolean) => (on ? [...list.filter((x) => x !== v), v] : list.filter((x) => x !== v));
  const branch = draft.ref.trim() || selected?.default_branch || 'main';
  const kind: ProjectKind = info?.kind || 'unknown';
  const nativeOk = supportsNativePlugins(kind);
  const nativeStatus = kind === 'unknown' ? 'SCAN REQUIRED' : nativeOk ? 'COMPATIBLE' : 'NOT COMPATIBLE';
  const integration = INTEGRATIONS.find((i) => i.id === draft.integration) || INTEGRATIONS[0];
  const siteHost = (() => { try { return new URL(draft.sourceUrl).hostname; } catch { return ''; } })();

  const inspect = async () => {
    const id = ++scanId.current; setScanBusy(true); setScanErr(''); setScanMsg('Reading repository…'); p.setCompat(null);
    try {
      const findings: Finding[] = []; let manifest: Manifest | null = null; let manifestFound = false; let sw = false; let assetLinks: boolean | null = null; let iconUrl = ''; let kindNow: ProjectKind = 'unknown';
      let commit = '', workflow = false, signing: 'Your key' | 'Default key' = 'Default key'; let html = '';
      if (selected) {
        const ref = branch; const t = await getTree(token, selected.full_name, ref); const paths = t.tree.filter((x) => x.type === 'blob').map((x) => x.path);
        try { commit = (await github<{ sha: string }>(token, `/repos/${selected.full_name}/commits/${enc(ref)}`)).sha; } catch { /* optional */ }
        workflow = paths.includes(`.github/workflows/${ANDROID_WORKFLOW_FILE}`);
        try { signing = (await listGithubRepoSecrets(token, selected.full_name)).some((x) => x.name === 'ANDROID_KEYSTORE_BASE64') ? 'Your key' : 'Default key'; } catch { /* needs admin; default */ }
        const pkgText = await readFile(token, selected.full_name, 'package.json', ref); kindNow = projectKind(paths, pkgText);
        const mp = paths.find((x) => /(^|\/)(manifest\.webmanifest|manifest\.json|site\.webmanifest)$/i.test(x) && !/node_modules|android\//.test(x));
        if (mp) { const txt = await readFile(token, selected.full_name, mp, ref); if (txt) try { manifest = JSON.parse(txt); manifestFound = true; } catch { /* unreadable */ } }
        const ip = paths.find((x) => /^(public\/)?index\.html$/.test(x)); if (ip) html = (await readFile(token, selected.full_name, ip, ref)) || '';
        sw = paths.some((x) => /(^|\/)(sw|service-worker|serviceworker)\.[cm]?[jt]s$/i.test(x));
        setScanMsg('Scanning source files for native compatibility…');
        const files = paths.filter(isAnalyzable).sort((a, b) => Number(!/^src\//.test(a)) - Number(!/^src\//.test(b)) || a.length - b.length).slice(0, 60);
        const loaded = (await pool(files, 6, async (f) => { try { return { path: f, content: (await readFile(token, selected.full_name, f, ref)) || '' }; } catch { return { path: f, content: '' }; } })).filter((f) => f.content);
        if (id === scanId.current) p.setCompat(analyzeCompat(loaded, { apiBaseUrl: draft.apiBaseUrl, signInMode: draft.signInMode }));
        if (manifest?.icons?.length) { const best = [...manifest.icons].sort((a, b) => parseInt(String(b.sizes || '0'), 10) - parseInt(String(a.sizes || '0'), 10))[0]; const src = best.src; iconUrl = /^https?:\/\//i.test(src) ? src : `https://raw.githubusercontent.com/${selected.full_name}/${enc(ref)}/${src.replace(/^\.?\//, '').split('/').map(enc).join('/')}`; }
      }
      if (draft.sourceUrl.trim()) {
        setScanMsg('Checking the live web app…');
        try {
          const r = await fetch(draft.sourceUrl.trim()); findings.push({ ok: r.ok, text: r.ok ? `Start page responded with HTTP ${r.status}` : `Start page responded with HTTP ${r.status}` }); const text = await r.text(); html = text || html;
          const href = text.match(/<link[^>]+rel=["'][^"']*manifest[^"']*["'][^>]+href=["']([^"']+)["']/i)?.[1] || text.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["'][^"']*manifest[^"']*["']/i)?.[1];
          if (href) { try { const mu = new URL(href, r.url || draft.sourceUrl).toString(); const mr = await fetch(mu); if (mr.ok) { manifest = await mr.json(); manifestFound = true; if (manifest?.icons?.[0]?.src) iconUrl = new URL(manifest.icons[0].src, mu).toString(); } } catch { /* unreadable */ } }
          if (/serviceWorker\.register/.test(text)) sw = true;
          try { const a = await fetch(new URL('/.well-known/assetlinks.json', draft.sourceUrl).toString()); assetLinks = a.ok; } catch { assetLinks = null; }
        } catch { findings.push({ ok: false, text: 'The live address could not be read from this browser (the site may block cross-origin reads). Repository files are used instead.' }); }
      }
      const icons = manifest?.icons || []; const hasIcon = icons.some((i) => /512x512|192x192/.test(i.sizes || '')) || icons.length > 0;
      const maskable = icons.some((i) => (i.purpose || '').includes('maskable'));
      if (!manifestFound) findings.push({ ok: false, text: 'No readable Web App Manifest; Pothub will use the page title, meta tags and favicons instead (Chrome needs a manifest for the best install experience)' });
      if (!icons.some((i) => /512x512/.test(i.sizes || ''))) findings.push({ ok: false, text: 'No icon found: add a 512×512 PNG to your manifest' });
      if (!maskable) findings.push({ ok: false, text: 'No maskable icon: Android will pad the icon on a white tile' });
      findings.push(/<meta[^>]+name=["']viewport["']/i.test(html) ? { ok: true, text: 'Mobile viewport meta tag present' } : { ok: false, text: 'No mobile viewport meta tag found' });
      findings.push(sw ? { ok: true, text: 'Service worker found' } : { ok: false, text: 'No service worker found (not required for a bundled Capacitor app; a Trusted Web Activity would need a network connection to open)' });
      const startUrl = manifest?.start_url || '/'; const scope = manifest?.scope || (() => { try { return new URL(draft.sourceUrl).pathname; } catch { return '/'; } })();
      if (id !== scanId.current) return;
      setInfo({ branch, commit, workflow, signing, kind: kindNow, findings, manifest, manifestFound, serviceWorker: sw, assetLinks, iconUrl, maskable, hasIcon, scope, startUrl });
      const name = manifest?.name || manifest?.short_name || selected?.name || '';
      setDraft((d) => ({ ...d, appName: d.appName || name, launcherName: d.launcherName || manifest?.short_name || name, packageName: d.packageName || (siteHost ? packageFromHost(siteHost) : ''), themeColor: d.themeColor || (HEX.test(manifest?.theme_color || '') ? manifest!.theme_color! : ''), backgroundColor: d.backgroundColor || (HEX.test(manifest?.background_color || '') ? manifest!.background_color! : ''), startUrl: d.startUrl && d.startUrl !== '/' ? d.startUrl : startUrl }));
      if (selected) { try { setIntState(await integrationState(token, selected.full_name, branch, integration)); } catch { setIntState('unknown'); } }
    } catch (e) { if (id === scanId.current) setScanErr(e instanceof Error ? e.message : 'Project inspection failed.'); }
    finally { if (id === scanId.current) { setScanBusy(false); setScanMsg(''); } }
  };
  useEffect(() => { if (selected) void inspect(); else setInfo(null); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [selected?.full_name]);
  useEffect(() => { if (!selected) return; integrationState(token, selected.full_name, branch, integration).then(setIntState).catch(() => setIntState('unknown')); }, [draft.integration, selected?.full_name]);

  const commitSelectedNative = async () => {
    if (!selected) return;
    setIntBusy(true); setIntMsg('');
    try {
      const payload = { schema: 1, generatedAt: new Date().toISOString(), repository: selected.full_name, branch, buildEngine: 'capacitor', permissions: cfg.permissions, features: cfg.features, plugins: cfg.plugins, nativeBridge: cfg.autowire, linkRules: cfg.links, splash: cfg.splash, android: { minSdk: cfg.minSdk, orientation: cfg.orientation, display: cfg.display, predictiveBack: cfg.predictiveBack } };
      const content = JSON.stringify(payload, null, 2) + '\n';
      await commitFiles(token, selected.full_name, branch, [{ path: '.monygist/native-features.json', content }], 'Configure selected Capacitor native features');
      setIntMsg('Selected native APIs, plugin requirements and Android settings committed to .monygist/native-features.json. Build the Capacitor APK to install the plugins and apply manifest settings.');
    } catch (e) { setIntMsg(e instanceof Error ? e.message : 'Could not commit native feature configuration.'); }
    finally { setIntBusy(false); }
  };

  const install = async () => {
    if (!selected) return; setIntBusy(true); setIntMsg('');
    try { await installIntegration(token, selected.full_name, branch, integration, draft.integrationNotes); setIntState('current'); setIntMsg(`Committed ${integrationPath(integration)} to ${selected.full_name}@${branch}. Rebuild after pulling the change.`); }
    catch (e) { setIntMsg(e instanceof Error ? e.message : 'The integration could not be committed.'); } finally { setIntBusy(false); }
  };

  const cfg = useMemo(() => buildStudioConfig(draft), [draft]);
  const fingerprint = useMemo(() => configFingerprint(draft), [draft]);
  const planned = new Set(cfg.plugins.map((x) => x.id));
  const settingsCurrent = !!draft.lastBuild && draft.lastBuild.cfg === fingerprint;
  const repoChanged = !!draft.lastBuild && !!info?.commit && draft.lastBuild.sha !== info.commit;
  const neverBuilt = !draft.lastBuild;
  const addRule = (pattern: string, mode: LinkMode) => setDraft((d) => (d.linkRules.some((r) => r.pattern === pattern) ? d : { ...d, linkRules: [...d.linkRules, { pattern, mode }] }));
  const selectedPerms = draft.permissions.length;
  const pwaReady = !!info && info.manifestFound && info.hasIcon && info.serviceWorker;
  const filteredRepos = repos.filter((r) => r.full_name.toLowerCase().includes(pickerQ.toLowerCase()));

  return <div className="forge-studio studio">
    <div className="studio-projects" role="tablist" aria-label="Projects"><button className="studio-chip active" role="tab" aria-selected="true">{selected?.name || 'Choose a repository'}</button><button className="studio-chip ghost" onClick={p.onNew}>+ New</button></div>

    <Card title="Repository & web app" icon="⌥">
      <div className="forge-repo-picker"><button className="btn forge-repo-picker-trigger" aria-haspopup="listbox" aria-expanded={pickerOpen} onClick={() => setPickerOpen((v) => !v)}><span><small>GitHub repository</small><strong>{selected?.full_name || 'Choose a repository'}</strong></span><span aria-hidden="true">⌄</span></button>
        {pickerOpen && <div className="forge-repo-picker-menu"><input value={pickerQ} onChange={(e) => setPickerQ(e.target.value)} placeholder="Search repositories…" aria-label="Search repositories" />{filteredRepos.map((r) => <button key={r.id} onClick={() => { setPickerOpen(false); setPickerQ(''); p.onSelectRepo(r); }}><strong>{r.full_name}</strong><small>{r.private ? 'Private' : 'Public'} · {r.default_branch || 'default branch'}</small></button>)}</div>}</div>
      <Field label="Live web app address"><input type="url" inputMode="url" value={draft.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} placeholder="https://your-app.example.com" /></Field>
      <button className="btn primary studio-wide" disabled={(!selected && !draft.sourceUrl.trim()) || scanBusy} onClick={() => void inspect()}>{scanBusy ? scanMsg || 'Inspecting…' : '🔍 Discover'}</button>
      {scanErr && <div className="notice error">{scanErr}</div>}
      {info && <><div className="studio-tiles"><div><small>Branch</small><b>{info.branch}</b></div><div><small>Commit</small><b>{info.commit.slice(0, 7) || '—'}</b></div><div><small>Workflow</small><b className={info.workflow ? 'ok' : 'warn'}>{info.workflow ? 'Installed' : 'Added on first build'}</b></div><div><small>Signing</small><b className={info.signing === 'Your key' ? 'ok' : ''}>{info.signing}</b></div></div>
        <div className="studio-findings">{info.findings.map((f, i) => <div key={i} className={`studio-finding ${f.ok ? 'ok' : 'warn'}`}><span aria-hidden="true">{f.ok ? '✓' : '△'}</span><span>{f.text}</span></div>)}</div>
        <div className="studio-pwa"><div className="studio-pwa-head"><div><strong>PWA credentials discovered</strong><p className="muted small">Pothub uses the live manifest as the primary source, then fills missing values from the repository.</p></div><span className={`studio-ring ${pwaReady ? 'ok' : 'warn'}`}>{pwaReady ? 'PWA READY' : 'PWA NEEDS ATTENTION'}</span></div>
          <dl><dt>Manifest</dt><dd>{info.manifestFound ? 'Found' : 'Not found'}</dd><dt>Start URL</dt><dd className="mono">{info.startUrl}</dd><dt>Scope</dt><dd className="mono">{info.scope}</dd><dt>Service worker</dt><dd className={info.serviceWorker ? 'ok' : 'warn'}>{info.serviceWorker ? 'Detected' : 'Not detected'}</dd></dl>
          <div className="studio-chips"><span>{info.manifest?.display || 'standalone'}</span><span>{info.manifest?.orientation || 'default'}</span><span>{info.hasIcon ? 'Icon detected' : 'No icon'}</span><span>Asset Links: {info.assetLinks === null ? 'unknown' : info.assetLinks ? 'published' : 'not published'}</span></div></div></>}
    </Card>

    <Card title="Automatic app identity" icon="📦" tag={selected ? `EDITING ${selected.name.toUpperCase()}` : undefined}>
      {info?.iconUrl && <img className="studio-icon" src={info.iconUrl} alt="" width={48} height={48} />}
      <Field label="App name"><input value={draft.appName} onChange={(e) => set('appName', e.target.value)} placeholder="e.g. Pothub" /></Field>
      <Field label="Package ID"><input className="mono" value={draft.packageName} onChange={(e) => set('packageName', e.target.value.toLowerCase())} placeholder={siteHost ? packageFromHost(siteHost) : 'app.example.name'} autoCapitalize="none" /></Field>
      <Field label="Version"><input value={draft.versionName} onChange={(e) => set('versionName', e.target.value)} placeholder="1.0.0 (blank keeps the project's)" /></Field>
      <Field label="Version code" hint="blank keeps the project's"><input inputMode="numeric" value={draft.versionCode} onChange={(e) => set('versionCode', e.target.value.replace(/\D/g, ''))} placeholder="e.g. 2" /></Field>
      <Field label="Minimum version code" hint="optional"><input className="mono" inputMode="numeric" value={draft.minVersionCode} onChange={(e) => set('minVersionCode', e.target.value.replace(/\D/g, ''))} placeholder="Raise the project's code to at least this" /></Field>
      <Field label="Launcher name" hint="under the icon"><input value={draft.launcherName} onChange={(e) => set('launcherName', e.target.value)} placeholder="Pothub" maxLength={30} /></Field>
      <Field label="Icon"><input readOnly value={info?.iconUrl ? 'Detected from manifest' : 'Uses the project icon'} /></Field>
      <Field label="Branch"><input value={draft.ref} onChange={(e) => set('ref', e.target.value)} placeholder={selected?.default_branch || 'main'} /></Field>
      <p className="muted small">The package ID is generated from the domain and reused on future builds so updates keep the same Android identity. You can set your own (like com.yourbrand.app), but changing it on a published app makes Android treat the new build as a different app, so users cannot update to it. Leave the version code blank to keep the project's own, or set a minimum if Play reports a higher one.</p>
    </Card>

    <Card title="Native features" icon="🔧">
      <p className="muted small">Choose only what your app really uses. Pothub adds the matching Android declarations; Android still asks users at runtime for sensitive access. Extra permissions that are never used can cause store-review problems.</p>
      <More label="MORE permissions (contacts, camera, location, audio, media, sensors and device access)" open={selectedPerms > 0}>
        {PERMISSIONS.map((x) => <label className={`studio-check ${nativeOk ? 'ok' : 'warn'}`} key={x.key}><input type="checkbox" checked={draft.permissions.includes(x.key)} disabled={!nativeOk} onChange={(e) => set('permissions', toggle<PermissionKey>(draft.permissions, x.key, e.target.checked))} /><span><b>{x.label} <em className={`studio-badge ${nativeOk ? 'green' : kind === 'unknown' ? 'amber' : 'red'}`}>{nativeOk ? 'COMPATIBLE' : kind === 'unknown' ? 'SCAN REQUIRED' : 'NOT COMPATIBLE'}</em></b><small>{x.detail}</small></span></label>)}
      </More>
    </Card>

    <Card title="Native app features" icon="📱" tag="ENGINE-DEPENDENT">
      <p className="muted small">Capacitor is the only supported APK engine. The repository scan determines whether the selected native APIs can be installed into this project. Green means compatible, red means not compatible, and an unscanned repository must be discovered first.</p><div className={`studio-compat ${nativeOk ? 'green' : 'red'}`}><b>{nativeStatus}</b><p className="muted small">Detected repository type: {kind}. {nativeOk ? 'Native plugins can be installed by the Capacitor build workflow.' : 'Select and scan a Capacitor or supported web repository before enabling native APIs.'}</p></div>
      <p className="muted small">Pothub auto-selects Capacitor + Gradle when the repository has a package.json build script that produces index.html. Engine requirements are checked before packaging, and Android manifest entries are applied for the selected native integrations.</p>
      <More label="MORE backend & sign-in survival settings">
        <p className="muted small">A bundled app runs from localhost. Enter your public HTTPS API origin if your app uses a backend. The server must support the selected auth method; Pothub cannot retrofit your backend’s authentication automatically.</p>
        <Field label="API base URL (HTTPS)"><input type="url" value={draft.apiBaseUrl} onChange={(e) => set('apiBaseUrl', e.target.value)} placeholder="https://yourapp.example.com" /></Field>
        <Field label="API path prefixes"><input value={draft.apiPrefixes} onChange={(e) => set('apiPrefixes', e.target.value)} placeholder="/api" /></Field>
        <Field label="Sign-in mode"><select value={draft.signInMode} onChange={(e) => set('signInMode', e.target.value as StudioDraft['signInMode'])}>{SIGN_IN_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></Field>
        <Field label="Return URL scheme"><input className="mono" value={draft.returnScheme} onChange={(e) => set('returnScheme', e.target.value)} placeholder={`auto from package ID (${schemeFromPackage(draft.packageName)})`} autoCapitalize="none" /></Field>
        <Field label="Web fallback URL"><input type="url" value={draft.fallbackUrl} onChange={(e) => set('fallbackUrl', e.target.value)} placeholder="https://your-app.example.com/" /></Field>
        <div className={`studio-compat ${p.compat?.status || 'amber'}`}>
          <div className="studio-compat-head"><span className={`studio-badge ${p.compat?.status || 'amber'}`}>{(p.compat?.status || (scanBusy ? 'SCANNING' : 'NOT RUN')).toUpperCase()}</span><strong>Native compatibility report</strong><small>{p.compat ? `${p.compat.files} files` : ''}</small></div>
          {p.compat ? <><p className="muted small">{p.compat.blocking} blocking · {p.compat.warnings} warnings</p><div className="studio-compat-list">{p.compat.findings.length ? p.compat.findings.map((f, i) => <div key={i} className={f.level}><b>{f.level === 'blocking' ? 'BLOCKING' : 'WARNING'} · {f.file}:{f.line}</b><span>{f.message}</span></div>) : <span className="muted small">No compatibility findings.</span>}</div></> : <p className="muted small">Press Discover to scan the repository.</p>}
        </div>
        {!!p.compat?.blocking && <label className="studio-check ack"><input type="checkbox" checked={draft.ackCompat} onChange={(e) => set('ackCompat', e.target.checked)} /><span><b>I understand, build anyway.</b><small>I acknowledge that unresolved compatibility findings may cause sign-in, API, deep links or server features to fail. Pothub records this acknowledgement. This does not guarantee those features will work.</small></span></label>}
      </More>
      <More label="Native features, permissions & integrations" open>
        <p className="muted small">Expand only the capabilities your app actually uses. Pothub checks engine compatibility before building.</p>
        {FEATURES.map((f) => { const ok = nativeOk; return <label className={`studio-feature ${ok ? 'ok' : 'warn'}`} key={f.id}><input type="checkbox" disabled={!ok && !draft.features.includes(f.id)} checked={draft.features.includes(f.id)} onChange={(e) => set('features', toggle(draft.features, f.id, e.target.checked))} /><span><b>{f.title} <em className={`studio-badge ${ok ? 'green' : 'amber'}`}>{ok ? 'COMPATIBLE' : kind === 'unknown' ? 'SCAN REQUIRED' : 'NOT COMPATIBLE'}</em></b><small>{f.desc}</small><small className={ok ? 'okline' : 'warnline'}>{ok ? 'Green · Capacitor plugin can be installed and packaged.' : kind === 'unknown' ? 'Red until repository compatibility has been checked.' : 'Red · this repository type cannot receive Capacitor native plugins.'}</small></span></label>; })}
        <p className="muted small">Capacitor source-build bridge (plugins installed when the build succeeds)</p>
        {BRIDGE_ORDER.map((id) => <label className="studio-check bridge" key={id}><input type="checkbox" checked={planned.has(id)} disabled={!nativeOk || (planned.has(id) && !draft.plugins.includes(id))} onChange={(e) => set('plugins', toggle(draft.plugins, id, e.target.checked))} /><span>{PLUGINS[id].label}</span></label>)}
        <p className="muted small">Plugins shown ticked but greyed are required by a feature you selected above. Plugins are installed at the version that matches your project’s Capacitor release.</p><button className="btn primary studio-wide" disabled={!selected || !nativeOk || intBusy || (!draft.features.length && !draft.plugins.length && !draft.permissions.length)} onClick={() => void commitSelectedNative()}>{intBusy ? 'Committing selected APIs…' : '↥ Auto-commit selected features & APIs to repository'}</button><p className="muted small">This writes a versioned .monygist/native-features.json configuration to the selected branch. The APK build then installs the selected Capacitor packages and applies supported Android settings; it does not invent app screens or provider credentials.</p>
        <More label="URL-only native shell features"><p className="muted small">Google Play judges whether the app is more than a website and whether each declared permission is used. Add the script to your site and use these features in real screens; do not enable features you will not use. Pothub builds use the Capacitor engine, so URL-only shells are not offered here.</p></More>
      </More>
    </Card>

    <Card title="Pothub Integration Engine" icon="✦">
      <p className="muted small">Pothub uses deterministic, version-aware integration templates and repository checks; no AI provider is called. Supported native plugins are added only when the project version can be detected. Provider credentials and server-side services must be configured securely. Review the atomic commit, rebuild, and test on a device; a source commit is not proof the APK works.</p>
      <Field label="Integration to add"><select value={draft.integration} onChange={(e) => set('integration', e.target.value)}>{INTEGRATIONS.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</select></Field>
      <Field label="Optional requirements"><input value={draft.integrationNotes} onChange={(e) => set('integrationNotes', e.target.value)} placeholder="e.g. add to profile screen, use existing button" /></Field>
      <div className="studio-compat green"><b>✓ COMPATIBLE</b><p className="muted small">{integration.desc} It is added as a web helper at {integrationPath(integration)}{integration.plugins.length ? `; it uses the ${integration.plugins.map((x) => PLUGINS[x]?.label || x).join(', ')} plugin when selected in the bridge list` : ''}; provider configuration may still be required.</p></div>
      <button className="btn primary studio-wide" disabled={!selected || intBusy} onClick={() => void install()}>{intBusy ? 'Committing…' : '✦ Install / update integration'}</button>
      {intState !== 'unknown' && <span className={`studio-pill ${intState === 'current' ? 'ok' : 'warn'}`}>{intState === 'current' ? 'UP TO DATE' : intState === 'missing' ? 'NOT INSTALLED' : 'OUTDATED / UPDATE NEEDED'}</span>}
      {intMsg && <div className="notice" role="status">{intMsg}</div>}
      {selected && <p className="muted small">Target: {selected.full_name} · {branch}</p>}
    </Card>

    <Card title="Link handling" icon="🔗" tag="DEFAULT">
      <p className="muted small">Choose what happens when someone taps a link in the app. Links on your own site always stay inside the app. Add a domain, a custom domain, or a link type such as <code>tel:</code>. The first matching rule wins.</p>
      <div className="studio-modes">{LINK_MODES.map((m) => <div key={m.id}><b>{m.title}</b><small>{m.desc}</small></div>)}</div>
      {draft.linkRules.map((r, i) => <div className="studio-rule" key={i}><input aria-label="Link pattern" value={r.pattern} onChange={(e) => setDraft((d) => ({ ...d, linkRules: d.linkRules.map((x, j) => (j === i ? { ...x, pattern: e.target.value } : x)) }))} placeholder="example.com or tel:" autoCapitalize="none" /><select aria-label="Link behaviour" value={r.mode} onChange={(e) => setDraft((d) => ({ ...d, linkRules: d.linkRules.map((x, j) => (j === i ? { ...x, mode: e.target.value as LinkMode } : x)) }))}>{LINK_MODES.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</select><button className="icon-btn" aria-label="Remove rule" onClick={() => setDraft((d) => ({ ...d, linkRules: d.linkRules.filter((_, j) => j !== i) }))}>✕</button></div>)}
      <div className="studio-chips actions"><button className="studio-chip accent" onClick={() => setDraft((d) => ({ ...d, linkRules: [...d.linkRules, { pattern: '', mode: 'internal' }] }))}>+ Add link</button>{LINK_PRESETS.map((pr) => <button className="studio-chip" key={pr.label} onClick={() => pr.rules.forEach((r) => addRule(r.pattern, r.mode))}>+ {pr.label}</button>)}</div>
      <p className="muted small">The standalone app enforces these rules inside the app: internal links stay in the app with no bar, external links open in the phone’s browser, other links go to Android. Internal domains are also registered so the app opens when someone taps a link to them. Sign-in pages (for example accounts.google.com) must be added as internal to stay in the app.</p>
      <p className="muted small">No rules: your site stays in the app and other websites open in the phone’s browser.</p>
    </Card>

    <Card title="Screen & gestures" icon="📲">
      <p className="muted small">Built into the APK at build time.</p>
      <div className="studio-options"><button className="studio-option selected" aria-pressed="true" disabled><b>Capacitor / native Android</b><small>Only supported APK workflow. Bundles the web app with native Android plugins and Gradle.</small></button></div>
      <div className="studio-options">{DISPLAYS.map((e) => <button key={e.id} className={`studio-option ${draft.display === e.id ? 'selected' : ''}`} onClick={() => set('display', e.id)} aria-pressed={draft.display === e.id}><b>{e.title}</b><small>{e.desc}</small></button>)}</div>
      <label className="studio-check"><input type="checkbox" checked={draft.predictiveBack} onChange={(e) => set('predictiveBack', e.target.checked)} /><span><b>Predictive back gesture</b><small>Android 13+ shows the back-swipe preview animation. Older phones ignore it.</small></span></label>
      <Field label="Google Play app-signing SHA-256" hint="optional"><input className="mono" value={draft.sha256} onChange={(e) => set('sha256', e.target.value)} placeholder="Play Console → Setup → App signing" autoCapitalize="characters" /></Field>
      <p className="muted small">Device target affects Android manifest declarations; it does not redesign your website for TV, car or watch screens. The standalone app never shows an address bar. Fullscreen also hides the status and navigation bars (swipe from an edge to peek). With the SHA-256 set, the build log prints the assetlinks.json to publish on your site.</p>
    </Card>

    <Card title="Splash screen editor" icon="🌅" tag="ANDROID NATIVE">
      <p className="muted small">Configure the native launch screen generated for the Capacitor Android project. Use a publicly reachable HTTPS image; keep it high-resolution with a transparent logo for best results.</p>
      <Field label="Splash background color"><div className="studio-color"><input type="color" aria-label="Splash background color" value={HEX.test(draft.backgroundColor) ? draft.backgroundColor : '#101010'} onChange={(e) => set('backgroundColor', e.target.value)} /><input className="mono" value={draft.backgroundColor} onChange={(e) => set('backgroundColor', e.target.value)} placeholder="#101010" /></div></Field>
      <Field label="Splash logo / image URL" hint="optional HTTPS PNG, WebP or JPEG"><input type="url" value={draft.splashImageUrl} onChange={(e) => set('splashImageUrl', e.target.value)} placeholder="https://example.com/splash-logo.png" /></Field>
      <div className="studio-splash-preview" style={{ background: HEX.test(draft.backgroundColor) ? draft.backgroundColor : '#101010' }}>{draft.splashImageUrl ? <img src={draft.splashImageUrl} alt="Splash preview" /> : <b>{draft.appName || selected?.name || 'Your app'}</b>}<small>Android launch preview</small></div>
    </Card>

    <Card title="More app info" icon="🛠">
      <p className="muted small">Colors, start page, orientation, Android version support, extra trusted domains and shortcuts. Change anything, then rebuild.</p>
      {([['themeColor', 'Theme color'], ['backgroundColor', 'Background (splash) color']] as const).map(([k, l]) => <Field key={k} label={l}><div className="studio-color"><input type="color" aria-label={`${l} picker`} value={HEX.test(draft[k]) ? draft[k] : '#000000'} onChange={(e) => set(k, e.target.value)} /><input className="mono" value={draft[k]} onChange={(e) => set(k, e.target.value)} placeholder="#0d1117 (blank keeps the project's)" /></div></Field>)}
      <Field label="Start URL"><input value={draft.startUrl} onChange={(e) => set('startUrl', e.target.value)} placeholder="/" /></Field>
      <Field label="Orientation"><select value={draft.orientation} onChange={(e) => set('orientation', e.target.value as StudioDraft['orientation'])}>{ORIENTATIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      <Field label="Minimum Android version"><select value={draft.minSdk} onChange={(e) => set('minSdk', Number(e.target.value))}>{MIN_SDKS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      <Field label="Android device type"><select value={draft.deviceTarget} onChange={(e) => set('deviceTarget', e.target.value as StudioDraft['deviceTarget'])}><option value="phone">Phone / general Android</option><option value="tablet">Tablet</option><option value="tv">Android TV</option><option value="automotive">Android Automotive</option><option value="wear">Wear OS</option></select></Field>
      <Field label="Output"><select value={draft.output} onChange={(e) => set('output', e.target.value)}>{OUTPUTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      <Field label="Build type"><select value={draft.buildType} onChange={(e) => set('buildType', e.target.value)}><option value="release">Release (signed, installable)</option><option value="debug">Debug (for testing; APK only)</option></select></Field>
      <div className="forge-checks">{[['tests', 'Run tests first'], ['lint', 'Type check / lint first']].map(([k, l]) => <label key={k}><input type="checkbox" checked={draft.quality.includes(k)} onChange={(e) => set('quality', toggle(draft.quality, k, e.target.checked))} />{l}</label>)}</div>
      <Field label="Extra trusted domains" hint="one per line, https://..."><textarea rows={3} value={draft.trustedDomains} onChange={(e) => set('trustedDomains', e.target.value)} placeholder="https://auth.yourapp.com" /></Field>
      <div className="studio-shortcuts"><div className="row between"><span>App shortcuts <em>(long-press the icon)</em></span><button className="studio-link" disabled={draft.shortcuts.length >= 4} onClick={() => setDraft((d) => ({ ...d, shortcuts: [...d.shortcuts, { name: '', path: '/' }] }))}>+ Add</button></div>
        {draft.shortcuts.map((s, i) => <div className="studio-rule" key={i}><input aria-label="Shortcut name" value={s.name} maxLength={25} onChange={(e) => setDraft((d) => ({ ...d, shortcuts: d.shortcuts.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) }))} placeholder="Name" /><input aria-label="Shortcut path" value={s.path} onChange={(e) => setDraft((d) => ({ ...d, shortcuts: d.shortcuts.map((x, j) => (j === i ? { ...x, path: e.target.value } : x)) }))} placeholder="/path" autoCapitalize="none" /><button className="icon-btn" aria-label="Remove shortcut" onClick={() => setDraft((d) => ({ ...d, shortcuts: d.shortcuts.filter((_, j) => j !== i) }))}>✕</button></div>)}</div>
      <More label="Signing"><p className="muted small">APK builds are signed with a temporary key so the APK installs for testing. For Google Play, add these repository secrets in GitHub (Settings, Secrets and variables, Actions) and builds use your own key: ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD. The first build adds one workflow file (.github/workflows/{ANDROID_WORKFLOW_FILE}) to your repository and runs on your own free GitHub Actions minutes.</p></More>
    </Card>

    <Card title="Build status" icon="⟳">
      <div className="studio-chips"><span className={`studio-pill ${neverBuilt || repoChanged ? 'warn' : 'ok'}`}>{neverBuilt ? 'No build yet' : repoChanged ? 'APK outdated: repo changed' : 'APK matches repo'}</span><span className={`studio-pill ${settingsCurrent || neverBuilt ? 'ok' : 'warn'}`}>{neverBuilt ? 'Build settings new' : settingsCurrent ? 'Build settings current' : 'Build settings changed'}</span><span className={`studio-pill ${neverBuilt || repoChanged || !settingsCurrent ? 'warn' : 'ok'}`}>{neverBuilt || repoChanged || !settingsCurrent ? 'Build required' : 'Up to date'}</span></div>
    </Card>

    <div className="forge-build-footer forge-build-dock">{p.error && <div className="notice error" role="alert" ref={p.errorRef}><b>Build not started.</b> {p.error}</div>}<button className="btn primary forge-build-btn" disabled={p.busy || scanBusy || !selected} onClick={p.onBuild}>{p.busy ? 'Starting Capacitor APK build…' : '▶ Build APK'}</button></div>
  </div>;
}
