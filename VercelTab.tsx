import { useDialog } from '../ui/Dialog';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import { AnalyzePanel } from './AnalyzePanel';
import { buildSteps, extractError, logTail, type BuildStep, type LogLine } from './buildLog';
import { LogView } from './LogView';
import { isBuilding, isFailed, loadVercelToken, saveVercelToken, signOutVercel, vcDeployments, vcEvents, vcProjects, type VcDeployment, type VcProject } from './vercel';
import type { Failure } from './flow';
import type { Repo } from './github';

const ago = (ms: number) => { if (!ms) return ''; const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : s < 86400 ? `${Math.round(s / 3600)}h ago` : `${Math.round(s / 86400)}d ago`; };
const MARK: Record<BuildStep['state'], string> = { done: '✓', failed: '✕', running: '', pending: '○' };

/** Vercel deployment: connect once, then two cards (build steps, build logs) and, when the build failed, the Analyze button. */
export function VercelTab({ ghToken, repo }: { ghToken: string; repo: Repo | null }) {
  const dialog=useDialog();
  const [token, setToken] = useState<string | null>(null);
  const [copyNote, setCopyNote] = useState('');
  const [input, setInput] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice,setNotice]=useState('');
  const [projects, setProjects] = useState<VcProject[]>([]); const [pid, setPid] = useState('');
  const [dep, setDep] = useState<VcDeployment | null>(null);
  const [deployments, setDeployments] = useState<VcDeployment[]>([]);
  const [selectedDeploymentId, setSelectedDeploymentId] = useState('');
  const selectedDeploymentIdRef = useRef('');
  const [lines, setLines] = useState<LogLine[]>([]);
  const [analyze, setAnalyze] = useState(false);
  const [analyzeCollapsed, setAnalyzeCollapsed] = useState(false);
  const project = projects.find((p) => p.id === pid) ?? null;
  const alive = useRef(true); useEffect(() => () => { alive.current = false; }, []);

  const fail = (e: unknown, fallback: string) => { if (alive.current) setError(e instanceof Error ? e.message : fallback); };
  const loadProjects = useCallback(async (t: string) => {
    setBusy(true); setError('');
    try {
      const list = await vcProjects(t); if (!alive.current) return;
      setProjects(list);
      const saved = localStorage.getItem('pothub.vercel.project') || '';
      const match = list.find((p) => repo && p.repo.toLowerCase() === repo.full_name.toLowerCase()) ?? list.find((p) => p.id === saved) ?? list[0];
      setPid(match?.id ?? '');
      if (!list.length) setError('This token can see no Vercel projects.');
    } catch (e) { fail(e, 'Could not reach Vercel.'); } finally { if (alive.current) setBusy(false); }
  }, [repo]);
  useEffect(() => { void loadVercelToken().then((t) => { setToken(t); if (t) void loadProjects(t); }); }, [loadProjects]);
  // A different repository selects the Vercel project linked to it.
  useEffect(() => { const m = projects.find((p) => repo && p.repo.toLowerCase() === repo.full_name.toLowerCase()); if (m) setPid(m.id); }, [repo, projects]);

  const refresh = useCallback(async (forceLatest = false) => {
    if (!token || !project) return;
    try {
      const list = (await vcDeployments(token, project)).slice(0, 10); if (!alive.current) return;
      setDeployments(list);
      const selected = (forceLatest ? null : list.find((item) => item.id === selectedDeploymentIdRef.current)) ?? list[0] ?? null;
      selectedDeploymentIdRef.current = selected?.id ?? ''; setSelectedDeploymentId(selectedDeploymentIdRef.current); setDep(selected); setError('');
      setLines(selected ? await vcEvents(token, project, selected.id).catch(() => []) : []);
    } catch (e) { fail(e, 'Could not read deployments.'); }
  }, [token, project]);
  useEffect(() => { setDep(null); setDeployments([]); selectedDeploymentIdRef.current = ''; setSelectedDeploymentId(''); setLines([]); if (project) { localStorage.setItem('pothub.vercel.project', project.id); setBusy(true); void refresh().finally(() => { if (alive.current) setBusy(false); }); } }, [project?.id, refresh]);
  // While a build is running the cards keep up with it.
  useEffect(() => { if (!dep || !isBuilding(dep.state)) return; const t = setInterval(() => void refresh(), 8000); return () => clearInterval(t); }, [dep, refresh]);

  const connect = async () => {
    const t = input.trim(); if (!t) return;
    setBusy(true); setError('');
    try { const list = await vcProjects(t); await saveVercelToken(t); setToken(t); setInput(''); setProjects(list); setPid(list.find((p) => repo && p.repo.toLowerCase() === repo.full_name.toLowerCase())?.id ?? list[0]?.id ?? ''); }
    catch (e) { fail(e, 'Could not connect to Vercel.'); } finally { setBusy(false); }
  };
  const disconnect = async () => {
    if(!await dialog.confirm('Remove the saved Vercel personal access token from this device? Revoke it separately in Vercel token settings.',{title:'Disconnect Vercel',danger:true}))return;
    try {
      await signOutVercel();
      setToken(''); setProjects([]); setPid(''); setDep(null); setDeployments([]); selectedDeploymentIdRef.current = ''; setSelectedDeploymentId(''); setLines([]);
      setError('');
      setNotice('Vercel personal access token removed from this device. Revoke it separately in Vercel token settings.');
    } catch(e) { fail(e,'Could not disconnect Vercel. Your saved token was kept.'); }
  };

  if (token === null) return <div className="rp-card"><p className="rp-muted">Loading…</p></div>;
  if (!token) return (
    <div className="rp-card rp-connect">
      <h2>Connect Vercel with a personal access token</h2>
      <p className="rp-muted">Paste a token. PotHub verifies it by listing your projects before saving it.</p>
      <input type="password" autoComplete="off" spellCheck={false} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void connect(); }} placeholder="Paste Vercel access token" aria-label="Vercel access token" />
      <button className="btn primary" disabled={busy || !input.trim()} onClick={() => void connect()}>{busy ? 'Verifying token…' : 'Verify token'}</button>
      <a className="rp-muted" href="https://vercel.com/account/tokens" target="_blank" rel="noreferrer">Create a personal access token</a>
      {notice && <p className="rp-ok" role="status">{notice}</p>}
      {error && <p className="rp-err" role="alert">{error}</p>}
    </div>
  );

  const chooseDeployment = async (id: string) => {
    selectedDeploymentIdRef.current = id; setSelectedDeploymentId(id);
    const selected = deployments.find((item) => item.id === id) ?? null;
    setDep(selected); setLines([]);
    if (!selected || !token || !project) return;
    setBusy(true); setError('');
    try { const nextLines = await vcEvents(token, project, selected.id); if (alive.current) setLines(nextLines); }
    catch (e) { fail(e, 'Could not read this deployment log.'); }
    finally { if (alive.current) setBusy(false); }
  };

  const state = dep?.state ?? '';
  const steps = dep ? buildSteps(lines, state) : [];
  const err = dep && isFailed(state) ? extractError(lines) : null;
  const logText = lines.flatMap((l) => l.text.split('\n')).filter((t) => t.trim());
  const failure: Failure | null = dep && project && isFailed(state) ? {
    kind: 'vercel', title: `Vercel build ${dep.sha.slice(0, 7) || dep.id}`, repo: project.repo || dep.repo || repo?.full_name || '',
    branch: dep.branch || repo?.default_branch || 'main', error: err?.text ?? 'The build failed, but no error line was recognised in the log.', log: logTail(lines), named: err?.files ?? [],
  } : null;

  return (
    <div className="rp-stack">
      <div className="rp-bar">
        <Select label="Vercel project" value={pid} options={projects.map((p) => ({ value: p.id, label: p.name }))} onChange={setPid} className="rp-sel" />
        <button className="rp-ib" aria-label="Refresh" disabled={busy} onClick={() => { setBusy(true); void refresh(true).finally(() => { if (alive.current) setBusy(false); }); }}><Icon name="refresh" size={18} /></button>
        <button className="rp-ib" aria-label="Disconnect Vercel" onClick={() => void disconnect()}><Icon name="close" size={18} /></button>
      </div>
      {error && <p className="rp-err" role="alert">{error}{/401|403/i.test(error) ? ' Token is invalid, expired, or missing required permissions. Create a new personal access token with project/deployment read access.' : ''}</p>}
      <section className="rp-card" aria-label="Build steps">
        <div className="rp-chead"><h2>Build steps</h2>{dep && <span className={`rp-pill ${isFailed(state) ? 'bad' : isBuilding(state) ? 'run' : 'ok'}`}>{state.toLowerCase()}</span>}</div>
        {deployments.length > 0 && <div className="rp-build-history">
          <Select label="Recent builds · last 10" value={selectedDeploymentId} options={deployments.map((item, index) => ({
            value: item.id,
            label: `${index + 1}. ${item.state.toLowerCase()} · ${item.sha.slice(0, 7) || item.id.slice(0, 12)} · ${ago(item.created)}`
          }))} onChange={(id) => void chooseDeployment(id)} className="rp-sel" />
        </div>}
        {dep ? <>
          <p className="rp-sub">{dep.message || dep.id}<span>{dep.sha.slice(0, 7)}{dep.branch ? ` · ${dep.branch}` : ''} · {ago(dep.created)}</span></p>
          <ol className="rp-steps">{steps.map((s) => <li key={s.id} className={s.state}><span className="rp-mark" aria-hidden="true">{s.state === 'running' ? <span className="spin" /> : MARK[s.state]}</span>{s.label}</li>)}</ol>
        </> : <p className="rp-muted">{busy ? 'Loading…' : 'No deployments yet.'}</p>}
      </section>
      <section className="rp-card" aria-label="Build logs">
        <div className="rp-chead"><h2>Build logs</h2><div className="rp-actions"><button className="rp-ib" type="button" disabled={!logText.length} title="Copy full Vercel build log" aria-label="Copy Vercel build log" onClick={() => { void navigator.clipboard.writeText(logText.join("\n")).then(() => setCopyNote("Vercel log copied")).catch(() => setCopyNote("Could not copy log; clipboard permission denied")); }}><Icon name="copy" size={17}/></button>{err && <span className="rp-pill bad">failed</span>}</div></div>{copyNote && <p className="rp-sub" role="status">{copyNote}</p>}
        {logText.length ? <LogView lines={logText} /> : <p className="rp-muted">{busy ? 'Loading…' : dep ? 'No log lines yet.' : '—'}</p>}
      </section>
      {failure && <button className="btn primary rp-analyze" onClick={() => { setAnalyzeCollapsed(false); setAnalyze(true); }}>Analyze</button>}
      {analyze && failure && <AnalyzePanel key={`${failure.title}@${failure.branch}`} failure={failure} token={ghToken} collapsed={analyzeCollapsed} onCollapse={() => setAnalyzeCollapsed((v) => !v)} onCommitted={() => { setTimeout(() => void refresh(), 5000); }} />}
    </div>
  );
}
