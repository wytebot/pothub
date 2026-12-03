import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import { enableNotifications, notifyDone, notifyWanted, remotePushEnrolled } from '../notify';
import { disableJobAlerts, enableJobAlerts, JOB_ALERT_SECRET, JOB_ALERT_URL_VAR, cancelWorkflowRun, createGithubRepoVariable, updateGithubRepoVariable, putGithubRepoSecret, listGithubRepoVariables, listGithubRepoSecrets, listCloudAgentRuns, runJobs, jobLog, rerunWorkflow, type Job, type Run, type Repo } from './github';

const providers = ['openai','anthropic','gemini','xai','deepseek','mistral','groq','openrouter','together'];
const defaults: Record<string,string> = {openai:'gpt-5',anthropic:'claude-sonnet-4-5',gemini:'gemini-2.5-pro',xai:'grok-4',deepseek:'deepseek-chat',mistral:'mistral-large-latest',groq:'llama-3.3-70b-versatile',openrouter:'openai/gpt-5',together:'meta-llama/Llama-3.3-70B-Instruct-Turbo'};
const active=(r:Run)=>r.status!=='completed';
const state=(r:Run)=>active(r)?r.status.replace('_',' '):(r.conclusion||'completed');
export function CloudAgentPanel({token,repo}:{token:string;repo:Repo}){
 const [runs,setRuns]=useState<Run[]>([]);const [selected,setSelected]=useState(0);const [jobs,setJobs]=useState<Job[]>([]);const [log,setLog]=useState('');const [loading,setLoading]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [note,setNote]=useState('');
 const [provider,setProvider]=useState('openai');const [model,setModel]=useState(defaults.openai);const [key,setKey]=useState('');const [configured,setConfigured]=useState(false);const [alerts,setAlerts]=useState(false);const alertsRef=useRef(false);const seen=useRef(new Map<number,string>());
 const refresh=useCallback(async()=>{setLoading(true);setError('');try{const r=await listCloudAgentRuns(token,repo.full_name);for(const x of r){const was=seen.current.get(x.id);if(was&&was!=='completed'&&x.status==='completed'&&!(alertsRef.current&&remotePushEnrolled()))void notifyDone({kind:'text',title:x.conclusion==='success'?'Cloud repair finished':x.conclusion==='cancelled'?'Cloud repair was cancelled':'Cloud repair needs attention',body:`${repo.full_name} · ${x.branch}. Tap to see the run.`,route:'/deployments'});seen.current.set(x.id,x.status);}setRuns(r);setSelected(c=>r.some(x=>x.id===c)?c:r[0]?.id||0);}catch(e){setError(e instanceof Error?e.message:'Unable to load MonyGist agent runs.');}finally{setLoading(false);}},[token,repo.full_name]);
 useEffect(()=>{void refresh();},[refresh]);
 useEffect(()=>{let live=true;void Promise.all([listGithubRepoVariables(token,repo.full_name),listGithubRepoSecrets(token,repo.full_name)]).then(([vars,secrets])=>{if(live){const p=vars.find(v=>v.name==='MONYGIST_PROVIDER')?.value||'openai';const m=vars.find(v=>v.name==='MONYGIST_MODEL')?.value||defaults[p]||'';setProvider(p);setModel(m);const on=!!secrets.find(s=>s.name===JOB_ALERT_SECRET)&&!!vars.find(v=>v.name===JOB_ALERT_URL_VAR);alertsRef.current=on;setAlerts(on);setConfigured(!!secrets.find(s=>s.name==='MONYGIST_API_KEY')||providers.some(p=>secrets.some(s=>s.name===`MONYGIST_${p.toUpperCase()}_API_KEY`)));}}).catch(e=>live&&setError(e instanceof Error?e.message:'Could not read cloud-agent settings.'));return()=>{live=false;};},[token,repo.full_name]);
 const run=runs.find(r=>r.id===selected)||runs[0];
 useEffect(()=>{let live=true;setJobs([]);setLog('');if(!run)return;const loadDetails=async()=>{try{const js=await runJobs(token,repo.full_name,run.id);if(!live)return;setJobs(js);const j=js.find(x=>x.status==='in_progress')||js.find(x=>x.conclusion==='failure')||js.at(-1);if(j){try{const text=await jobLog(token,repo.full_name,j.id);if(live)setLog(text.slice(-22000));}catch{if(live)setLog('Job log is unavailable in-app. Open the GitHub run to see full output.');}}}catch(e){if(live)setError(e instanceof Error?e.message:'Unable to read agent job details.');}};void loadDetails();const timer=active(run)?setInterval(()=>void loadDetails(),8000):undefined;return()=>{live=false;if(timer)clearInterval(timer);};},[token,repo.full_name,run?.id,run?.status,run?.conclusion]);
 useEffect(()=>{if(!runs.some(active))return;const t=setInterval(()=>void refresh(),8000);return()=>clearInterval(t);},[runs,refresh]);
 const saveSetup=async()=>{if(!model.trim()||!key.trim())return;setBusy(true);setError('');setNote('Saving encrypted secret and workflow variables…');try{const vars=await listGithubRepoVariables(token,repo.full_name);const putVar=async(name:string,value:string)=>{const exists=vars.some(v=>v.name===name);if(exists)await updateGithubRepoVariable(token,repo.full_name,name,value);else await createGithubRepoVariable(token,repo.full_name,name,value);};await putVar('MONYGIST_PROVIDER',provider);await putVar('MONYGIST_MODEL',model.trim());await putGithubRepoSecret(token,repo.full_name,'MONYGIST_API_KEY',key.trim());setKey('');setConfigured(true);setNote('Cloud agent credentials saved to GitHub Actions. Secret values are encrypted and cannot be read back.');}catch(e){setError(e instanceof Error?e.message:'Failed to configure cloud agent.');}finally{setBusy(false);}};
 const toggleAlerts=async()=>{setBusy(true);setError('');try{if(alerts){setNote('Turning job alerts off…');await disableJobAlerts(token,repo.full_name);alertsRef.current=false;setAlerts(false);setNote('Job alerts are off for this repository.');}else{setNote('Turning job alerts on…');if(!notifyWanted())await enableNotifications();await enableJobAlerts(token,repo.full_name);alertsRef.current=true;setAlerts(true);setNote('Job alerts are on. You will get a notification when a cloud repair or remote command finishes, even with the app closed.');}}catch(e){setNote('');setError(e instanceof Error?e.message:'Could not change job alerts.');}finally{setBusy(false);}};
 const cancel=async()=>{if(!run||!active(run))return;setBusy(true);try{await cancelWorkflowRun(token,repo.full_name,run.id);setNote(`Cancellation requested for run #${run.number}.`);await refresh();}catch(e){setError(e instanceof Error?e.message:'Could not cancel run.');}finally{setBusy(false);}};
 const retry=async()=>{if(!run)return;setBusy(true);try{await rerunWorkflow(token,repo.full_name,run.id);setNote(`Retry requested for run #${run.number}.`);await refresh();}catch(e){setError(e instanceof Error?e.message:'Could not retry run.');}finally{setBusy(false);}};
 return (
  <section className="rp-card monygist-cloud-agent">
   <div className="rp-chead">
    <h2><Icon name="code" size={18}/> MonyGist Cloud Agent</h2>
    <button className="btn sm" disabled={loading} onClick={() => void refresh()}><Icon name="refresh" size={15}/>Refresh</button>
   </div>
   <p className="rp-sub">GitHub-hosted repair jobs that continue when the app is closed. MonyGist installs its workflow on first dispatch.</p>
   <div className="cloud-agent-setup">
    <h3>Provider setup</h3>
    <p className="rp-sub">Configure once per repository. The API key is stored as an encrypted GitHub Actions secret; provider and model are non-secret workflow variables.</p>
    <div className="cloud-agent-form">
     <div className="field"><span className="rp-sub">Provider</span><Select label="Provider" value={provider} options={providers.map(p => ({ value: p, label: p }))} onChange={v => { setProvider(v); setModel(defaults[v] || ''); }} /></div>
     <label>Model ID<input value={model} onChange={e => setModel(e.target.value)} placeholder="provider model identifier"/></label>
     <label>API key<input type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} placeholder={configured ? 'Enter to rotate current key' : 'Paste provider API key'}/></label>
     <button className="btn primary" disabled={busy || !model.trim() || !key.trim()} onClick={() => void saveSetup()}>{busy ? 'Saving…' : configured ? 'Update configuration' : 'Save configuration'}</button>
    </div>
    <p className="cloud-agent-config-status">{configured ? 'Configured ✓ · key is write-only' : 'Not configured — save provider credentials before dispatching a task.'}</p>
    <div className="cloud-agent-alerts">
     <div><b>Job alerts</b><p className="rp-sub">Get a notification when a GitHub job finishes, even with the app closed. Pro feature.</p></div>
     <button className={`btn sm${alerts ? '' : ' primary'}`} disabled={busy} onClick={() => void toggleAlerts()}><Icon name="clock" size={15}/>{alerts ? 'Turn off' : 'Turn on'}</button>
    </div>
   </div>
   {note && <p className="rp-ok" role="status">{note}</p>}
   {error && <p className="rp-err" role="alert">{error}</p>}
   <div className="cloud-agent-runs">
    <div className="rp-chead"><h3>Agent runs</h3><span className="rp-muted">{runs.length} recent</span></div>
    {runs.length > 0 ? (
     <>
      <div className="cloud-agent-run-list">
       {runs.map(r => <button key={r.id} className={`cloud-agent-run ${selected === r.id ? 'selected' : ''}`} onClick={() => setSelected(r.id)}>
        <span className={`cloud-agent-dot ${active(r) ? 'active' : r.conclusion === 'success' ? 'success' : 'failure'}`}/>
        <span className="cloud-agent-run-name">{r.title}<small>#{r.number} · {r.branch} · {new Date(r.created).toLocaleString()}</small></span>
        <span className="cloud-agent-state">{state(r)}</span>
       </button>)}
      </div>
      {run && <div className="cloud-agent-detail">
       <div className="rp-chead"><strong>{run.title}</strong><div className="row wrap">
        <a className="btn sm" href={run.url} target="_blank" rel="noreferrer">Open GitHub <Icon name="external-link" size={14}/></a>
        {active(run) ? <button className="btn sm danger" disabled={busy} onClick={() => void cancel()}>Cancel</button> : <button className="btn sm" disabled={busy} onClick={() => void retry()}>Retry run</button>}
       </div></div>
       <div className="cloud-agent-jobs">{jobs.map(j => <article key={j.id}><b>{j.name}</b><span>{j.status}{j.conclusion ? ` · ${j.conclusion}` : ''}</span>{j.steps.map(step => <small key={step.number}>{step.conclusion === 'success' ? '✓' : step.status === 'in_progress' ? '◌' : step.conclusion === 'failure' ? '✕' : '○'} {step.name}</small>)}</article>)}</div>
       {log && <pre className="cloud-agent-log">{log}</pre>}
      </div>}
     </>
    ) : <p className="rp-muted">No cloud-agent runs yet. Configure the provider, then request a coding task with a repository tagged in chat.</p>}
   </div>
  </section>
 );
}
