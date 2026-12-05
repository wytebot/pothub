import { useEffect, useState } from 'react';
import { request, requestSite } from '../security/api';
import { useDraftAutosave } from '../hooks/useDraftAutosave';
import { auth } from '../firebase';
import { Icon } from '../ui/Icon';
import { analyze, backlinkSnippet, safeLabel, type Page, type Site, type LinkAudit, type TechnicalAudit } from './siteDiagnosis';

const KEY = 'pothub.sites.v1';
const REPORT_KEY = 'pothub.site-diagnosis.session.v2';
type Report = Page & { siteLabel?: string; links?: LinkAudit; technical?: TechnicalAudit };

function loadSites(): Site[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(v)) return [];
    return v.flatMap((x: { id?: unknown; url?: unknown; label?: unknown; verified?: unknown; crawl?: unknown }) => {
      if (!x || typeof x.url !== 'string') return [];
      try {
        const u = new URL(x.url); if (!['http:', 'https:'].includes(u.protocol)) return [];
        return [{ id: typeof x.id === 'string' ? x.id : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, url: u.toString(), label: typeof x.label === 'string' && x.label.trim() ? safeLabel(x.label) : u.hostname, verified: x.verified === true, crawl: x.crawl === true }];
      } catch { return []; }
    }).slice(0, 5);
  } catch { return []; }
}
function loadReports(): Record<string, Report> { try { const v = JSON.parse(sessionStorage.getItem(REPORT_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** Configured websites: add a site, verify ownership, allow crawling, then diagnose it, all from one card. */
/** Blogger and other XML templates reject a <meta> that is not self-closed, so the tag shown and copied always ends with " />" (also when an older server sends it without). */
const selfClosed = (tag: string) => tag.trim().replace(/\s*\/?>$/, ' />');

export function SiteTools() {
  const [sites, setSites] = useState<Site[]>(loadSites);
  const [siteDraft, setSiteDraft, clearSiteDraft] = useDraftAutosave('monygist.draft.add-site.v1', { url: '', label: '' });
  const { url, label } = siteDraft; const setUrl = (url: string) => setSiteDraft(d => ({ ...d, url })); const setLabel = (label: string) => setSiteDraft(d => ({ ...d, label }));
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState('');
  const [analysisSiteId, setAnalysisSiteId] = useState('');
  const [siteMenuOpen, setSiteMenuOpen] = useState(false);
  const [tags, setTags] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [working, setWorking] = useState<Record<string, string>>({});
  const [reports, setReports] = useState<Record<string, Report>>(loadReports);
  const [copied, setCopied] = useState('');
  const [premium, setPremium] = useState(false);
  const limit = premium ? 5 : 1;
  const addUrlValid = (() => { try { return ['http:', 'https:'].includes(new URL(url).protocol); } catch { return false; } })();

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(sites)); } catch { /* best effort */ } }, [sites]);
  useEffect(() => { try { sessionStorage.setItem(REPORT_KEY, JSON.stringify(reports)); } catch { /* best effort */ } }, [reports]);
  useEffect(() => {
    let alive = true;
    auth.currentUser?.getIdTokenResult().then(r => {
      if (!alive) return;
      const c = r.claims as Record<string, unknown>;
      const legacy = c.premium === true || c.pothubPro === true || c.pothubPlan === 'pro' || c.plan === 'pro';
      const raw = Number(c.pothubProUntil ?? 0); const until = raw > 1e11 ? raw / 1000 : raw;
      setPremium(legacy && (!until || until > Date.now() / 1000));
    }).catch(() => { if (alive) setPremium(false); });
    return () => { alive = false; };
  }, []);

  const open = sites.find(s => s.id === openId);
  const [tagBusy, setTagBusy] = useState<Record<string, boolean>>({});
  /** Asks the server for this site's tag. Always ends: the tag appears, or the reason is shown with a Try again button. */
  const loadTag = (site: Site) => {
    setTagBusy(b => ({ ...b, [site.id]: true })); setNotes(n => ({ ...n, [site.id]: '' }));
    requestSite<{ tag: string }>(`/api/sites/verify-token?site=${encodeURIComponent(site.url)}`, undefined, 15_000)
      .then(d => { if (typeof d.tag !== 'string' || !d.tag) throw new Error('The server did not send a tag. Try again.'); setTags(t => ({ ...t, [site.id]: selfClosed(d.tag) })); })
      .catch(e => setNotes(n => ({ ...n, [site.id]: message(e, 'Could not create a verification tag.') })))
      .finally(() => setTagBusy(b => ({ ...b, [site.id]: false })));
  };
  useEffect(() => {
    if (!open || open.verified || tags[open.id] || tagBusy[open.id]) return;
    loadTag(open);
  }, [open?.id, open?.verified]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (id: string, change: Partial<Site>) => setSites(list => list.map(x => x.id === id ? { ...x, ...change } : x));
  const note = (id: string, text: string) => setNotes(n => ({ ...n, [id]: text }));
  const busyWith = (id: string, what: string) => setWorking(w => ({ ...w, [id]: what }));

  function addSite() {
    if (sites.length >= limit) return;
    let clean: string;
    try { const parsed = new URL(url); if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Enter a valid HTTP or HTTPS website address.'); clean = parsed.toString(); }
    catch (e) { setError(message(e, 'Enter a valid website address.')); return; }
    const next: Site = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, url: clean, label: safeLabel(label || new URL(clean).hostname) };
    setSites(s => [...s, next]); setOpenId(next.id); clearSiteDraft(); setError('');
  }
  function removeSite(site: Site) {
    setSites(s => s.filter(x => x.id !== site.id)); setReports(r => { const n = { ...r }; delete n[site.id]; return n; });
    if (openId === site.id) setOpenId('');
    if (analysisSiteId === site.id) setAnalysisSiteId('');
    if (site.crawl) void request('/api/publishers/remove', { host: hostOf(site.url) }).catch(() => undefined);
  }
  async function copy(text: string, id: string) {
    try { await navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied(''), 1800); } catch { setError('Clipboard access failed. Select and copy the code manually.'); }
  }
  async function verify(site: Site) {
    busyWith(site.id, 'verify'); note(site.id, '');
    try { await requestSite('/api/sites/verify', { url: site.url }, 20_000); patch(site.id, { verified: true }); note(site.id, 'Site verified. You can allow crawling and run a diagnosis now.'); }
    catch (e) { note(site.id, message(e, 'Verification failed.')); }
    finally { busyWith(site.id, ''); }
  }
  async function toggleCrawl(site: Site, on: boolean) {
    patch(site.id, { crawl: on }); busyWith(site.id, 'crawl');
    if (!on) setReports(r => { const n = { ...r }; delete n[site.id]; return n; });
    try {
      if (on) {
        const r = await request<{ pageCount?: number; pages?: unknown[] }>('/api/publishers/crawl', { siteUrl: site.url, publish: true }, 30_000);
        const n = r.pageCount ?? r.pages?.length ?? 0;
        note(site.id, `MonyGist can crawl this site. ${n ? `${n} page${n === 1 ? '' : 's'} shared as short excerpts for citations, kept for 30 days.` : 'Short excerpts are shared for citations and kept for 30 days.'}`);
      } else {
        await request('/api/publishers/remove', { host: hostOf(site.url) });
        note(site.id, 'Crawling turned off. Shared excerpts were removed.');
      }
    } catch (e) {
      note(site.id, on ? `Crawling is allowed for diagnosis. Sharing excerpts for citations is not available right now: ${message(e, 'try again later.')}` : `Crawling turned off. Shared excerpts could not be removed right now: ${message(e, 'try again later.')}`);
    } finally { busyWith(site.id, ''); }
  }
  async function diagnose(site: Site) {
    busyWith(site.id, 'diagnose'); note(site.id, '');
    try {
      const data = await requestSite<{ pages: Page[]; links?: LinkAudit; technical?: TechnicalAudit }>('/api/sites/diagnose', { url: site.url }, 28_000);
      const page = data.pages?.[0];
      if (!page || typeof page.url !== 'string' || typeof page.text !== 'string') throw new Error('No readable page content was returned.');
      setReports(r => ({ ...r, [site.id]: { ...page, links: data.links, technical: data.technical, siteLabel: site.label } }));
      setAnalysisSiteId(site.id);
    } catch (e) {
      const m = message(e, 'Diagnosis failed.');
      if (/tag not found/i.test(m)) patch(site.id, { verified: false });
      note(site.id, m);
    } finally { busyWith(site.id, ''); }
  }

  const card = (site: Site) => {
    const isOpen = openId === site.id; const tag = tags[site.id]; const report = reports[site.id]; const busy = working[site.id];
    const checks = report ? analyze(report, report.technical, report.links) : []; const passed = checks.filter(c => c.ok).length;
    return <article className="notice stack site-card" key={site.id}>
      <div className="row between wrap">
        <strong>{site.label} <span className={`chip ${site.verified ? 'success' : 'warn'}`}>{site.verified ? 'Verified' : 'Not verified'}</span></strong>
        <div className="row">
          <button className="icon-btn" aria-label={`${isOpen ? 'Hide' : 'Show'} details for ${site.label}`} aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? '' : site.id)}><Icon name="dots" size={20} /></button>
          <button className="btn" onClick={() => removeSite(site)}>Remove</button>
        </div>
      </div>
      <a href={site.url} target="_blank" rel="noopener noreferrer">{site.url}</a>
      <label className="row site-consent">
        <input type="checkbox" checked={!!site.crawl} disabled={!site.verified || busy === 'crawl'} onChange={e => void toggleCrawl(site, e.target.checked)} />
        <span><strong>Allow MonyGist to crawl this site</strong><small className="muted"> {site.verified ? 'Lets MonyGist read your public pages for diagnosis and to find relevant information for research answers and citations. You can turn this off any time.' : 'Verify ownership in More details first.'}</small></span>
      </label>
      {notes[site.id] && <p className="small muted" role="status">{notes[site.id]}</p>}
      {isOpen && <div className="stack site-more">
        <section className="stack"><h3>Ownership</h3>
          {site.verified ? <p className="small muted">Ownership verified. Keep the meta tag in your site's &lt;head&gt; so MonyGist can re-check it.</p> : <>
            <p className="small muted">Paste this tag inside the &lt;head&gt; of your home page, publish the change, then tap Verify. MonyGist only reads your public page to find the tag.</p>
            <pre className="md-code"><code>{tag || ((tagBusy[site.id] || !notes[site.id]) ? 'Preparing your tag…' : notes[site.id])}</code></pre>
            <div className="row wrap">{!tag && !tagBusy[site.id] && !!notes[site.id] && <button className="btn primary" onClick={() => loadTag(site)}>Try again</button>}<button className="btn" disabled={!tag} onClick={() => void copy(tag, `tag-${site.id}`)}>{copied === `tag-${site.id}` ? 'Copied!' : 'Copy tag'}</button><button className="btn primary" disabled={!tag || busy === 'verify'} onClick={() => void verify(site)}>{busy === 'verify' ? 'Checking…' : 'Verify site'}</button></div></>}
        </section>
        <section className="stack"><h3>Diagnosis</h3>
          <p className="small muted">Quick crawl-based checks of your home page. These are heuristics, not a ranking prediction.</p>
          <div className="row wrap"><button className="btn primary" disabled={!site.verified || !site.crawl || !!busy} onClick={() => void diagnose(site)}>{busy === 'diagnose' ? 'Crawling…' : report ? 'Run again' : 'Run diagnosis'}</button></div>
          {(!site.verified || !site.crawl) && <p className="small muted">{!site.verified ? 'Verify the site first.' : 'Allow MonyGist to crawl this site to run a diagnosis.'}</p>}
          {report && <div className="stack">
            <p className="small"><strong>{passed} of {checks.length} signals passed</strong> · {report.text.length.toLocaleString()} characters read</p>
            <div className="diagnosis-bar"><span style={{ width: `${checks.length ? Math.round(passed / checks.length * 100) : 0}%`, background: '#22c55e' }} /></div>
            {checks.map(c => <details key={c.name}><summary>{c.name} <span className={`chip ${c.ok ? 'success' : 'warn'}`}>{c.ok ? 'Pass' : 'Review'}</span></summary><p className="small">{c.detail}</p>{!c.ok && <p className="small muted">{c.recommendation}</p>}</details>)}
            <details><summary>Content preview</summary><div className="crawl-preview">{report.text.slice(0, 2500)}{report.text.length > 2500 ? '…' : ''}</div></details>
          </div>}
        </section>
        <section className="stack"><h3>Backlink snippet</h3>
          <p className="small muted">Optional link snippet for a page you control. Free links use nofollow; Premium links are followed. No ranking guarantee.</p>
          <pre className="md-code"><code>{backlinkSnippet(site, premium)}</code></pre>
          <div className="row wrap"><button className="btn" onClick={() => void copy(backlinkSnippet(site, premium), `link-${site.id}`)}>{copied === `link-${site.id}` ? 'Copied!' : 'Copy snippet'}</button></div>
        </section>
      </div>}
    </article>;
  };

  const analysisSite = sites.find(site => site.id === analysisSiteId);
  const analysisReport = analysisSite ? reports[analysisSite.id] : undefined;
  const analysisChecks = analysisReport ? analyze(analysisReport, analysisReport.technical, analysisReport.links) : [];
  const analysisPassed = analysisChecks.filter(check => check.ok).length;
  const analysisPercent = analysisChecks.length ? Math.round(analysisPassed / analysisChecks.length * 100) : 0;

  return <section className="page site-tool-page">
    <header className="page-head site-page-head"><div><h1>Configured websites</h1><p className="muted small">Monitor your websites, review diagnostics and track improvement signals.</p></div>
      <div className="site-analysis-picker">
        <button className="btn site-picker-trigger" aria-haspopup="listbox" aria-expanded={siteMenuOpen} onClick={() => setSiteMenuOpen(v => !v)}><Icon name="gauge" size={17}/>{analysisSite?.label || 'Select website analysis'}<Icon name="chevron-down" size={15}/></button>
        {siteMenuOpen && <div className="site-picker-menu" role="listbox" aria-label="Choose a website analysis">{sites.map(site => <button key={site.id} role="option" aria-selected={analysisSiteId === site.id} className="site-picker-option" onClick={() => { setAnalysisSiteId(site.id); setSiteMenuOpen(false); }}>{site.label}<small>{reports[site.id] ? `${analyze(reports[site.id]).filter(c=>c.ok).length}/${analyze(reports[site.id]).length} signals passed` : 'No analysis yet'}</small></button>)}</div>}
      </div>
    </header>
    {analysisSite && <section className="panel site-analysis-page stack">
      <div className="row between wrap"><div><p className="eyebrow">WEBSITE ANALYSIS</p><h2>{analysisSite.label}</h2><a href={analysisSite.url} target="_blank" rel="noopener noreferrer">{analysisSite.url}</a></div><div className="row wrap"><button className="btn" onClick={() => setAnalysisSiteId('')}><Icon name="chevronLeft" size={16}/> Back to websites</button><button className="btn primary" disabled={!analysisSite.verified || !analysisSite.crawl || !!working[analysisSite.id]} onClick={() => void diagnose(analysisSite)}>{working[analysisSite.id] === 'diagnose' ? 'Analyzing…' : 'Refresh analysis'}</button></div></div>
      {!analysisReport ? <div className="notice">No completed analysis for this website yet. Verify ownership, allow crawling, then run diagnosis.</div> : <>
        <div className="site-analysis-overview">
          <div className="site-score-ring" style={{background:`conic-gradient(#22c55e ${analysisPercent*3.6}deg, #e5a93d 0deg)`}}><div><strong>{analysisPercent}%</strong><small>Health signals</small></div></div>
          <div className="site-score-copy"><h3>{analysisPercent >= 80 ? 'Strong foundation' : analysisPercent >= 50 ? 'Room to improve' : 'Needs attention'}</h3><p className="muted">{analysisPassed} of {analysisChecks.length} diagnostic signals passed · {analysisReport.text.length.toLocaleString()} characters analyzed.</p><div className="site-indicator-row"><span className="site-indicator good">{analysisPassed} passed</span><span className="site-indicator warn">{analysisChecks.length-analysisPassed} to review</span><span className="site-indicator neutral">Heuristic analysis</span></div></div>
        </div>
        <div className="site-analysis-grid"><article className="site-analytics-card"><h3>Signal performance</h3>{analysisChecks.map((check)=><div className="site-metric-bar" key={check.name}><div><span>{check.name}</span><strong>{check.ok ? 'Pass' : 'Review'}</strong></div><div className="diagnosis-bar"><span style={{width:check.ok?'100%':'28%',background:check.ok?'#22c55e':'#e5a93d'}}/></div></div>)}</article>
          <article className="site-analytics-card"><h3>Analysis breakdown</h3><div className="site-breakdown"><div className="site-breakdown-donut" style={{background:`conic-gradient(#22c55e 0deg ${analysisPercent*3.6}deg, #e5a93d ${analysisPercent*3.6}deg 360deg)`}}><div><strong>{analysisChecks.length}</strong><small>signals</small></div></div><div className="site-breakdown-legend"><span><i className="good-dot"/> Passed <b>{analysisPassed}</b></span><span><i className="warn-dot"/> Review <b>{analysisChecks.length-analysisPassed}</b></span></div></div><p className="muted small">These indicators are diagnostic heuristics, not search ranking predictions.</p></article></div>
        {analysisReport.links && <article className="site-analytics-card site-link-audit"><div className="row between wrap"><div><h3>Dead-link report</h3><p className="muted small">Checked {analysisReport.links.checked} of {analysisReport.links.discovered} links found on the home page.</p></div><div className="site-indicator-row"><span className="site-indicator good">{analysisReport.links.links.filter(x=>x.state==='ok').length} healthy</span><span className="site-indicator warn">{analysisReport.links.links.filter(x=>x.state==='broken').length} broken</span></div></div>
          {analysisReport.links.truncated && <p className="notice">The report is capped at 40 unique links to keep checks safe and responsive. Run again for a fresh sample.</p>}
          {analysisReport.links.links.length===0 ? <p className="muted small">No eligible HTTP/HTTPS links were found on this page.</p> : <div className="site-link-list">{analysisReport.links.links.map((link,i)=><div className="site-link-row" key={`${link.url}-${i}`}><span className={`site-link-state ${link.state}`}>{link.state==='ok'?'OK':link.state==='broken'?'Broken':link.state==='server-error'?'Server error':link.state==='restricted'?'Restricted':link.state==='unsafe'?'Unsafe redirect':'Unverified'}</span><div className="site-link-target"><a href={link.url} target="_blank" rel="noopener noreferrer">{link.url}</a><small>{link.status ? `HTTP ${link.status}` : 'No HTTP status'} · {link.reason}</small></div><button className="btn" onClick={()=>void copy(link.url,`dead-${i}`)}>{copied===`dead-${i}`?'Copied':'Copy URL'}</button></div>)}</div>}
        </article>}
        {analysisReport.technical && <article className="site-analytics-card"><h3>Technical page checks</h3><div className="site-technical-grid"><div><strong>{analysisReport.technical.imageCount}</strong><small>Images</small></div><div><strong>{analysisReport.technical.missingAlt}</strong><small>Missing alt</small></div><div><strong>{analysisReport.technical.h1Count}</strong><small>H1 headings</small></div><div><strong>{analysisReport.technical.hasMetaDescription?'Yes':'No'}</strong><small>Meta description</small></div><div><strong>{analysisReport.technical.hasViewport?'Yes':'No'}</strong><small>Viewport</small></div><div><strong>{analysisReport.technical.noindex?'Yes':'No'}</strong><small>Noindex</small></div></div></article>}
        <article className="site-analytics-card"><h3>Detailed findings</h3><div className="site-findings">{analysisChecks.map(check=><details key={check.name}><summary><span className={`site-finding-icon ${check.ok?'ok':'review'}`}>{check.ok?'✓':'!'}</span><span>{check.name}</span><span className={`chip ${check.ok?'success':'warn'}`}>{check.ok?'Passed':'Review'}</span></summary><p>{check.detail}</p>{!check.ok&&<p className="muted">Recommendation: {check.recommendation}</p>}</details>)}</div></article>
      </>}
    </section>}
    {!analysisSite && <div className="panel stack">
      <div className="row between wrap"><h2>Your websites ({sites.length}/{limit})</h2></div>
      <p className="muted small">{premium ? 'Premium: configure up to 5 websites.' : 'Free: configure 1 website. Premium unlocks up to 5 sites.'}</p>
      {!premium && <div className="notice site-upgrade"><p className="small muted"><strong>Need more websites?</strong> Premium manages several sites in one workspace. <a href="#/billing">View Premium</a></p></div>}
      {error && <p className="error" role="alert">{error}</p>}
      {sites.map(card)}
      {sites.length < limit && <div className="stack site-add"><h3>Add website</h3>
        <label>Website address<input className="field" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com" type="url" /></label>
        <label>Site name<input className="field" value={label} onChange={e => setLabel(e.target.value)} placeholder="My website" maxLength={80} /></label>
        <button className="btn primary" disabled={!addUrlValid} onClick={addSite}>Add website</button></div>}
    </div>}
  </section>;
}
