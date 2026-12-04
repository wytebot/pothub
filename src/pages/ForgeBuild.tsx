import { useEffect, useMemo, useRef, useState } from 'react';
import { platform } from '../platform';
import { startAndroidBuild, findStartedBuild, listAndroidBuilds, buildArtifacts, downloadBuildFiles, hasWorkflowPermission, type AndroidBuildRun } from '../repo/androidBuild';
import { useDraftAutosave } from '../hooks/useDraftAutosave';
import { loadGithubToken, listRepos, github, type Repo } from '../repo/github';
import { DEFAULT_DRAFT, buildStudioConfig, configFingerprint, validateStudio, type StudioDraft, type CompatReport } from '../repo/studioConfig';
import { ForgeStudio } from './ForgeStudio';
import { BuildRunDetails } from '../repo/BuildRunDetails';

const placeholder=(s:string)=>s;
/** Turns any text into a valid Android application id (lowercase segments that start with a letter). */
const suggestPackage=(seed:string)=>{const segs=seed.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(x=>/^[a-z]/.test(x)?x:`app${x}`);const joined=segs.slice(0,4).join('.');return joined.includes('.')?`com.${joined}`.replace(/^com\.com\./,'com.'):`com.${joined||'myapp'}.app`;};
const PACKAGE_RE=/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;
const sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
const runLabel=(r:AndroidBuildRun)=>r.status==='completed'?(r.conclusion==='success'?'Succeeded':r.conclusion==='cancelled'?'Cancelled':'Failed'):r.status==='in_progress'?'Running':'Queued';
/** Settings that belong to one repository; they are cleared when another repository is chosen. */
const REPO_FIELDS:Partial<StudioDraft>={appName:'',packageName:'',launcherName:'',versionName:'',versionCode:'',minVersionCode:'',themeColor:'',backgroundColor:'',startUrl:'/',ref:'',ackCompat:false,lastBuild:null};
export function ForgeBuild(){
 const [tab,setTab]=useState<'repos'|'studio'|'history'>('repos');
 const [token,setToken]=useState('');const [repos,setRepos]=useState<Repo[]>([]);const [repoBusy,setRepoBusy]=useState(false);const [repoError,setRepoError]=useState('');const [repoSearch,setRepoSearch]=useState('');const [selected,setSelected]=useState<Repo|null>(null);
 const [draft,setDraft]=useDraftAutosave<StudioDraft>('monygist.draft.forge-studio.v4',DEFAULT_DRAFT);
 const [compat,setCompat]=useState<CompatReport|null>(null);
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [started,setStarted]=useState<{repo:string;branch:string;workflowUrl:string}|null>(null);const [dlBusy,setDlBusy]=useState(0);const [dlMsg,setDlMsg]=useState('');const [dlError,setDlError]=useState('');const errorRef=useRef<HTMLDivElement|null>(null);const [runs,setRuns]=useState<AndroidBuildRun[]>([]);const [runsBusy,setRunsBusy]=useState(false);const [runsError,setRunsError]=useState('');const [openRun,setOpenRun]=useState(0);
 useEffect(()=>{if(error)errorRef.current?.scrollIntoView({behavior:'smooth',block:'center'});},[error]);
 useEffect(()=>{void(async()=>{try{const t=await loadGithubToken();setToken(t);if(t)await loadRepos(t);}catch(e){setRepoError(e instanceof Error?e.message:'Could not load connected GitHub repositories.');}})();},[]);
 const loadRepos=async(t=token)=>{if(!t){setRepoError('GitHub is not connected yet. Connect it in Codelab first, then return here.');return;}setRepoBusy(true);setRepoError('');try{setRepos(await listRepos(t));}catch(e){setRepoError(e instanceof Error?e.message:'Repository listing failed.');}finally{setRepoBusy(false);}};
 const filtered=useMemo(()=>repos.filter(r=>`${r.full_name} ${r.description||''}`.toLowerCase().includes(repoSearch.toLowerCase())),[repos,repoSearch]);
 const openStudio=(r:Repo)=>{if(selected?.full_name!==r.full_name){setCompat(null);setDraft(d=>({...d,...REPO_FIELDS,lastRepo:d.lastRepo}));}setSelected(r);setTab('studio');};
 const historyRepo=selected?.full_name||draft.lastRepo;
 const loadRuns=async()=>{if(!token||!historyRepo){setRuns([]);return;}setRunsBusy(true);setRunsError('');try{setRuns(await listAndroidBuilds(token,historyRepo));}catch(e){setRunsError(e instanceof Error?e.message:'Could not load build history.');}finally{setRunsBusy(false);}};
 useEffect(()=>{if(tab!=='history')return;void loadRuns();},[tab,token,historyRepo]);
 useEffect(()=>{if(tab!=='history'||!runs.some(r=>r.status!=='completed'))return;const t=window.setInterval(()=>void loadRuns(),15000);return()=>window.clearInterval(t);},[tab,runs]);
 const getFiles=async(run:AndroidBuildRun)=>{setDlBusy(run.id);setDlError('');setDlMsg('');try{const arts=await buildArtifacts(token,historyRepo,run.id);const a=arts.find(x=>x.name==='android-build');if(!a||a.expired)throw new Error(a?'This build has expired (builds are kept for 14 days). Run it again.':'This run has no build files. Open the run to see why.');const files=await downloadBuildFiles(token,historyRepo,a.id);for(const f of files)await platform.saveFile(f.blob,f.name);setDlMsg(`Saved ${files.map(f=>f.name).join(', ')}`);}catch(e){setDlError(e instanceof Error?e.message:'Download failed.');}finally{setDlBusy(0);}};
 const startBuild=async()=>{
  setError('');
  if(!token){setError('GitHub is not connected. Open Codelab, connect GitHub, then come back.');return;}
  if(!selected){setError('Choose a repository first (Repositories tab).');return;}
  const pkg=draft.packageName.trim(),vc=String(draft.versionCode).trim();
  if(pkg&&!PACKAGE_RE.test(pkg)){setError(`"${pkg}" is not a valid Android package name. Use lowercase words separated by dots, each starting with a letter, e.g. ${suggestPackage(selected.full_name)}.`);return;}
  if(vc&&(!/^\d+$/.test(vc)||Number(vc)<1)){setError('Version code must be a whole number of 1 or more (or leave it blank to keep the project\'s own).');return;}
  if(vc&&draft.minVersionCode&&Number(vc)<Number(draft.minVersionCode)){setError(`Version code ${vc} is lower than the minimum version code ${draft.minVersionCode}. Raise it or clear the minimum.`);return;}
  const invalid=validateStudio(draft);if(invalid){setError(invalid);return;}
  if(draft.sourceUrl.trim()&&!/^https:\/\/[^\s/]+/i.test(draft.sourceUrl.trim())){setError('The live web app address must start with https://.');return;}
  if(compat?.blocking&&!draft.ackCompat){setError('The native compatibility report has blocking findings. Open "Native app features → MORE backend & sign-in survival settings", review them and tick "I understand, build anyway".');return;}
  setBusy(true);setStarted(null);setDlMsg('');setDlError('');
  try{
   if(!(await hasWorkflowPermission(token)))throw new Error('Your GitHub connection does not have the "workflow" permission that builds need. In Codelab, disconnect GitHub, connect it again and accept the permission.');
   const branch=draft.ref.trim()||selected.default_branch||'main';
   const s=await startAndroidBuild(token,selected.full_name,branch,{output:draft.output as 'apk'|'aab'|'both',buildType:draft.buildType as 'release'|'debug',appName:draft.appName.trim(),appId:pkg,versionName:draft.versionName.trim(),versionCode:vc,checks:draft.quality,androidPermissions:draft.permissions,studioConfig:buildStudioConfig(draft)});
   let sha='';try{sha=(await github<{sha:string}>(token,`/repos/${selected.full_name}/commits/${encodeURIComponent(s.branch)}`)).sha;}catch{/* status chips fall back to "build required" */}
   setStarted({repo:selected.full_name,branch:s.branch,workflowUrl:s.workflowUrl});setDraft(d=>({...d,lastRepo:selected.full_name,lastBuild:{sha,cfg:configFingerprint(d),at:Date.now()}}));setTab('history');
   for(let i=0;i<8;i++){await sleep(2500);try{const r=await findStartedBuild(token,selected.full_name,s.branch,s.dispatchedAt);if(r){setRuns(await listAndroidBuilds(token,selected.full_name));break;}}catch{/* history refresh will retry */}}
  }catch(e){setError(e instanceof Error?e.message:'The build could not be started.');}
  finally{setBusy(false);}
 };
 return <section className="page forge-page"><header className="page-head forge-head"><div><p className="eyebrow">WEB → ANDROID</p><h1>App Builder Studio</h1><p className="muted">Choose a repository, inspect the project, configure the Android app and build a real APK or AAB.</p></div></header>
 <nav className="forge-tabs" aria-label="Builder pages">{([['repos','Repositories'],['studio','Studio'],['history','Build History']] as const).map(([v,l])=><button key={v} className={`forge-tab ${tab===v?'active':''}`} onClick={()=>setTab(v)}>{l}</button>)}</nav>
 {tab==='repos'&&<div className="forge-repository-page"><div className="panel"><div className="forge-card-head"><h2>Your repositories</h2><p className="muted">Uses the GitHub account you already connected in Codelab. No separate GitHub connection is needed here.</p></div><div className="forge-repo-toolbar"><input value={repoSearch} onChange={e=>setRepoSearch(e.target.value)} placeholder="Search repositories…"/><button className="btn" onClick={()=>void loadRepos()} disabled={repoBusy}>{repoBusy?'Refreshing…':'Refresh'}</button></div>{!token&&<div className="notice">GitHub connection is missing. <a href="#/codelab">Connect GitHub in Codelab</a>, then return to App Builder.</div>}{repoError&&<div className="notice error">{repoError}</div>}{repoBusy&&<p className="muted">Loading repositories…</p>}<div className="forge-repo-grid">{filtered.map(r=><article className="forge-repo-card" key={r.id}><div><strong>{r.full_name}</strong><span className="muted small">{r.private?'Private':'Public'} · {r.default_branch||'default branch'}</span><p className="muted small">{r.description||placeholder('No repository description')}</p></div><button className="btn primary" onClick={()=>void openStudio(r)}>Inspect in Studio</button></article>)}</div>{token&&repos.length===0&&!repoBusy&&!repoError&&<p className="muted">No repositories found.</p>}</div></div>}
 {tab==='studio'&&<ForgeStudio token={token} repos={repos} selected={selected} onSelectRepo={openStudio} onNew={()=>setTab('repos')} draft={draft} setDraft={setDraft} busy={busy} error={error} errorRef={errorRef} onBuild={()=>void startBuild()} compat={compat} setCompat={setCompat}/>}
 {tab==='history'&&<div className="forge-history"><div className="panel"><h2>Build History</h2><p className="muted">{historyRepo?`Builds for ${historyRepo}`:'Choose a repository and start a build to see it here.'}</p>{started&&<div className="notice success"><b>Build started</b><p>Running on branch {started.branch}. It usually takes 5–15 minutes. This page updates by itself.</p><a className="btn" href={started.workflowUrl} target="_blank" rel="noreferrer">Open workflow on GitHub</a></div>}{dlMsg&&<div className="notice success" role="status">{dlMsg}</div>}{dlError&&<div className="notice error" role="alert">{dlError}</div>}</div><div className="panel"><div className="row between"><h3>Recent builds</h3><button className="btn" onClick={()=>void loadRuns()} disabled={runsBusy||!historyRepo}>{runsBusy?'Refreshing…':'Refresh'}</button></div>{runsError&&<div className="notice error" role="alert">{runsError}</div>}{!runsError&&!runsBusy&&!runs.length&&<p className="muted">No builds yet.</p>}{runs.map(r=><article className="forge-repo-card" key={r.id}><div><strong>{r.title}</strong><span className="muted small">{runLabel(r)} · {r.branch} · {new Date(r.createdAt).toLocaleString()}</span></div><div className="row wrap">{r.status==='completed'&&r.conclusion==='success'&&<button className="btn primary" onClick={()=>void getFiles(r)} disabled={dlBusy===r.id}>{dlBusy===r.id?'Downloading…':'Download APK / AAB'}</button>}<button className="btn" onClick={()=>setOpenRun(openRun===r.id?0:r.id)} aria-expanded={openRun===r.id}>{openRun===r.id?'Hide steps & logs':'Steps & logs'}</button><a className="btn" href={r.url} target="_blank" rel="noreferrer">Open on GitHub</a></div>{openRun===r.id&&<BuildRunDetails token={token} repo={historyRepo} run={r}/>}</article>)}</div></div>}
 </section>;
}
