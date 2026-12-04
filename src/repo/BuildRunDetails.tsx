import { useCallback, useEffect, useRef, useState } from 'react';
import { platform } from '../platform';
import { buildRunJobs, buildRunLog, buildArtifacts, downloadBuildFiles, type AndroidBuildRun } from './androidBuild';
import type { Job } from './github';
import { LogView } from './LogView';

const stateOf = (status: string, conclusion: string | null): 'success' | 'failure' | 'running' | 'skipped' | 'pending' =>
  status === 'completed' ? (conclusion === 'success' ? 'success' : conclusion === 'skipped' || conclusion === 'cancelled' ? 'skipped' : 'failure')
  : status === 'in_progress' ? 'running' : 'pending';
const ICON = { success: '✓', failure: '✕', running: '◔', skipped: '–', pending: '○' } as const;

async function copyText(text: string): Promise<void> {
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return; } } catch { /* use the fallback */ }
  const t = Object.assign(document.createElement('textarea'), { value: text });
  t.style.cssText = 'position:fixed;opacity:0;top:0;left:0'; document.body.append(t); t.select();
  const ok = document.execCommand('copy'); t.remove();
  if (!ok) throw new Error('Copy is not available here. Use Download instead.');
}

/** Build steps and the log of one GitHub Actions build, with Copy and Download for the log. */
export function BuildRunDetails({ token, repo, run }: { token: string; repo: string; run: AndroidBuildRun }) {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [artifacts, setArtifacts] = useState<{id:number;name:string;size:number;expired:boolean}[]>([]);
  const [artifactError, setArtifactError] = useState(''); const [artifactsLoaded, setArtifactsLoaded] = useState(false);
  const [artifactBusy, setArtifactBusy] = useState(false);
  const [log, setLog] = useState(''); const [complete, setComplete] = useState(true);
  const [busy, setBusy] = useState(true); const [error, setError] = useState(''); const [msg, setMsg] = useState('');
  const live = run.status !== 'completed'; const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const j = await buildRunJobs(token, repo, run.id); if (!alive.current) return; setJobs(j);
      try { const a = await buildArtifacts(token, repo, run.id); if (!alive.current) return; setArtifacts(a); setArtifactError(''); setArtifactsLoaded(true); }
      catch (e) { if (alive.current) setArtifactError(e instanceof Error ? e.message : 'Could not load artifact metadata.'); }
      const l = await buildRunLog(token, repo, run.id, j); if (!alive.current) return; setLog(l.text); setComplete(l.complete);
    } catch (e) { if (alive.current) setError(e instanceof Error ? e.message : 'Could not load the build details.'); }
    finally { if (alive.current) setBusy(false); }
  }, [token, repo, run.id]);
  useEffect(() => { void load(); }, [load, run.status, run.conclusion]);
  useEffect(() => { if (!live) return; const t = window.setInterval(() => void load(), 20000); return () => window.clearInterval(t); }, [live, load]);

  const downloadArtifact = async (artifactId:number) => {
    setArtifactBusy(true); setMsg('');
    try { const files = await downloadBuildFiles(token, repo, artifactId); for (const f of files) await platform.saveFile(f.blob, f.name); setMsg(`Saved ${files.map(f=>f.name).join(', ')}.`); }
    catch(e) { setError(e instanceof Error ? e.message : 'Artifact download failed.'); }
    finally { setArtifactBusy(false); }
  };
  const copy = async () => { setMsg(''); try { await copyText(log); setMsg('Log copied.'); } catch (e) { setMsg(e instanceof Error ? e.message : 'Copy failed.'); } };
  const download = async () => {
    setMsg('');
    try { const r = await platform.saveFile(new Blob([log], { type: 'text/plain' }), `build-${run.id}-log.txt`); setMsg(r === 'saved' ? 'Log saved.' : 'Download cancelled.'); }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Could not save the log.'); }
  };

  return (
    <div className="br-details">
      <div className="br-card br-artifacts">
        <div className="br-head"><h4>Compiled binary artifacts</h4><span className="br-note">{artifacts.length} available</span></div>
         {artifactError && <p className="notice error" role="alert">{artifactError}</p>}{artifactsLoaded && !artifacts.length && <p className="br-note">No artifacts have been published for this run yet.</p>}
        {artifacts.map(a=><div className="br-artifact" key={a.id}><div><strong>{a.name}</strong><small>{(a.size/1024/1024).toFixed(1)} MB · {a.expired?'Expired':'Ready'}</small></div><button className="btn primary" disabled={a.expired||artifactBusy} onClick={()=>void downloadArtifact(a.id)}>{artifactBusy?'Preparing…':a.expired?'Expired':'Download artifact'}</button></div>)}
      </div>
      <div className="br-card">
        <div className="br-head"><h4>Pipeline stages execution</h4><button className="btn" onClick={() => void load()} disabled={busy}>{busy ? 'Loading…' : 'Refresh'}</button></div>
        {error && <div className="notice error" role="alert">{error}</div>}
        {jobs && !jobs.length && <p className="br-note">GitHub has not started a job for this run yet.</p>}
        {jobs?.map((j) => (
          <div key={j.id}>
            <div className="br-job">{j.name}</div>
            <ol className="br-steps">
              {j.steps.map((s) => { const st = stateOf(s.status, s.conclusion); return <li key={s.number} className={`br-step ${st}`}><span className="br-ico" aria-hidden="true">{ICON[st]}</span><span>{s.name}</span><small>{st === 'failure' ? 'failed' : st}</small></li>; })}
            </ol>
          </div>
        ))}
      </div>
      <div className="br-card br-log-box">
        <div className="br-head">
          <h4>Cloud build console</h4>
          <div className="br-actions">
            <button className="btn" onClick={() => void copy()} disabled={!log}>Copy</button>
            <button className="btn" onClick={() => void download()} disabled={!log}>Download</button>
          </div>
        </div>
        {msg && <p className="br-note" role="status">{msg}</p>}
        {log ? <LogView lines={log.split('\n')} max={1500} /> : <p className="br-note">{busy ? 'Loading log…' : 'No log yet.'}</p>}
        {!complete && log && <p className="br-note">Some job logs were not available from GitHub. Open the run on GitHub for the raw log.</p>}
      </div>
    </div>
  );
}
