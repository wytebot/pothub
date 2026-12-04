// GitHub access shared by the Deployments page, Codelab, the analysis chat and the Ask MonyGist repo picker.
// The token lives only on this device (secure storage on the phone, browser storage on the web).
import { Capacitor } from '@capacitor/core';
import { requestSite } from '../security/api';
import agentWorkflowTemplate from '../../.github/workflows/monygist-agent.yml?raw';
import agentScriptTemplate from '../../scripts/monygist-agent.mjs?raw';
import codelabCommandWorkflowTemplate from '../../.github/workflows/monygist-codelab-command.yml?raw';
import { notifyDone } from '../notify';
import { unzipSync, strFromU8 } from 'fflate';
import { normalizeBranchName } from './branchResolution';
export { normalizeBranchName } from './branchResolution';

export type Repo = { id: number; name: string; full_name: string; private: boolean; default_branch: string; description?: string; pushed_at?: string };
export type TreeItem = { path: string; type: 'blob' | 'tree'; sha: string; size?: number; mode?: string };
export type FileChange = { path: string; content: string | null };
export type Run = { id: number; name: string; title: string; status: string; conclusion: string | null; branch: string; sha: string; url: string; number: number; created: string; event: string };
export type Step = { name: string; status: string; conclusion: string | null; number: number };
export type Job = { id: number; name: string; status: string; conclusion: string | null; steps: Step[] };
export type GhDeployment = { id: number; env: string; ref: string; sha: string; created: string; state: string; target: string; log: string };

const API = 'https://api.github.com';
export const GH_SESSION = 'pothub.github.session';
export const GH_STATE = 'pothub.github.state';
export const GH_OAUTH = 'pothub.github.oauth';
const NATIVE_KEY = 'pothub.github.token';

export async function loadGithubToken(): Promise<string> {
  try {
    if (Capacitor.isNativePlatform()) { const { SecureStorage } = await import('@aparajita/capacitor-secure-storage'); const v = await SecureStorage.get(NATIVE_KEY); return typeof v === 'string' ? v : ''; }
    return localStorage.getItem(GH_SESSION) || '';
  } catch { return ''; }
}
export async function saveGithubToken(token: string): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) { const { SecureStorage } = await import('@aparajita/capacitor-secure-storage'); await SecureStorage.set(NATIVE_KEY, token); } else localStorage.setItem(GH_SESSION, token);
  } catch { throw new Error('Could not save the GitHub session on this device.'); }
}
export async function clearGithubToken(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) { const { SecureStorage } = await import('@aparajita/capacitor-secure-storage'); await SecureStorage.remove(NATIVE_KEY); } else localStorage.removeItem(GH_SESSION);
  } catch { /* nothing to clear */ }
}

const enc = encodeURIComponent;
const encPath = (p: string) => p.split('/').map(enc).join('/');

export async function github<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(init?.headers || {}) } });
  if (!r.ok) {
    const j = await r.json().catch(() => ({})) as { message?: string };
    let hint = '';
    if (r.status === 401) hint = ' The GitHub session expired; reconnect GitHub.';
    else if (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') { const reset = Number(r.headers.get('x-ratelimit-reset')); hint = reset ? ` Rate limit resets at ${new Date(reset * 1000).toLocaleTimeString()}.` : ' GitHub rate limit reached.'; }
    else if (r.status === 403) hint = ' GitHub denied access. Check fine-grained token repository selection, Contents read/write, Actions read/write, and organization SSO approval; reconnect after changing token access.';
    else if (r.status === 404) hint = ' GitHub deliberately returns 404 for private repositories the token cannot see. Confirm the repository is selected in the token, the account still has access, and the branch/path exists. For commits, grant Contents read/write; for builds, also grant Actions read/write and workflow permission. Reconnect GitHub after changing access.';
    else if (r.status === 409) hint = ' The repository changed; refresh and retry.';
    else if (r.status === 422) hint = ' GitHub rejected this change; check branch rules.';
    throw new Error(`${j.message || `GitHub request failed (${r.status})`}${hint}`);
  }
  return (r.status === 204 ? undefined : await r.json()) as T;
}

export function from64(text: string): string { const bin = atob(text.replace(/\n/g, '')); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); }

/** A repository path that stays inside the repository. */
export function safePath(path: string): string {
  const p = path.trim().replace(/^\/+/, '');
  if (!p || p.split('/').some((x) => !x || x === '.' || x === '..')) throw new Error(`"${path}" is not a valid repository path.`);
  return p;
}

export const whoami = (token: string) => github<{ login: string }>(token, '/user');

/** The signed-in person's repositories, newest activity first. Free account access is capped at 10 total repositories. */
export async function listRepos(token: string): Promise<Repo[]> {
  let pro = false;
  try { pro = (await requestSite<{ premium?: boolean }>('/api/billing/status')).premium === true; } catch { /* guests and offline are treated as free */ }
  if (!pro) return (await github<Repo[]>(token, '/user/repos?per_page=10&sort=updated')).slice(0, 10);
  const all: Repo[] = [];
  for (let page = 1; page <= 10; page++) { const part = await github<Repo[]>(token, `/user/repos?per_page=100&sort=updated&page=${page}`); all.push(...part); if (part.length < 100) break; }
  return all;
}

/** Fetch every branch page. A partial first page can otherwise hide the selected branch. */
export async function listBranches(token: string, full: string): Promise<string[]> {
  const all: string[] = [];
  for (let page = 1; page <= 100; page++) {
    const part = await github<{ name: string }[]>(token, `/repos/${full}/branches?per_page=100&page=${page}`);
    all.push(...part.map((b) => b.name));
    if (part.length < 100) return all;
  }
  throw new Error(`GitHub returned more than 10,000 branches for ${full}; narrow the repository before committing.`);
}

/** Resolve a branch through GitHub's branch API, then fall back to the Git References API. */
export async function getBranchHead(token: string, full: string, branch: string): Promise<string> {
  const name = normalizeBranchName(branch);
  if (!name) throw new Error('Choose a valid branch before committing.');
  try {
    const result = await github<{ commit: { sha: string } }>(token, `/repos/${full}/branches/${enc(name)}`);
    if (result.commit?.sha) return result.commit.sha;
    throw new Error(`GitHub returned no commit SHA for branch “${name}”.`);
  } catch (error) {
    if (!(error instanceof Error) || !/404/.test(error.message)) throw error;
    // Git refs is a useful compatibility fallback for branch names containing encoded slashes.
    const ref = await github<{ object?: { sha?: string } }>(token, `/repos/${full}/git/ref/heads/${encPath(name)}`);
    if (!ref.object?.sha) throw new Error(`GitHub returned no commit SHA for branch “${name}”.`);
    return ref.object.sha;
  }
}


export async function getTree(token: string, full: string, ref: string): Promise<{ tree: TreeItem[]; truncated: boolean }> {
  const t = await github<{ tree: TreeItem[]; truncated?: boolean }>(token, `/repos/${full}/git/trees/${enc(ref)}?recursive=1`);
  return { tree: t.tree.filter((x) => x.type === 'blob').sort((a, b) => a.path.localeCompare(b.path)), truncated: !!t.truncated };
}

/** One text file at a branch or commit. Returns null for binary or missing files. */
export async function readFile(token: string, full: string, path: string, ref: string): Promise<string | null> {
  try {
    const d = await github<{ content?: string; encoding?: string }>(token, `/repos/${full}/contents/${encPath(path)}?ref=${enc(ref)}`);
    if (typeof d.content !== 'string') return null;
    const text = d.encoding === 'base64' ? from64(d.content) : d.content;
    return text.includes('\u0000') ? null : text;
  } catch { return null; }
}

/**
 * Commits every change in ONE commit on `branch` (Git data API): new and edited files replace the old ones, a null content deletes the file.
 * Throws before anything is written if the branch moved while the change was being prepared.
 */
export async function commitFiles(token: string, full: string, branch: string, changes: FileChange[], message: string, modes: Record<string, string> = {}): Promise<{ sha: string; url: string }> {
  if (!changes.length) throw new Error('There is nothing to commit.');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(full)) throw new Error('Invalid GitHub repository identifier.');
  if (!branch || branch.length > 240 || branch.includes('..')) throw new Error('Invalid GitHub branch name.');
  // Fail before creating blobs when the token cannot write to this repository.
  const access = await github<Repo & { permissions?: { push?: boolean } }>(token, `/repos/${full}`);
  if (access.full_name.toLowerCase() !== full.toLowerCase()) throw new Error('GitHub repository identity changed. Re-select the repository before committing.');
  if (access.permissions?.push === false) throw new Error(`Your GitHub connection has read-only access to ${full}. Grant Contents write access and reconnect.`);
  const ref = await github<{ object: { sha: string } }>(token, `/repos/${full}/git/ref/heads/${encPath(branch)}`);
  const base = await github<{ tree: { sha: string } }>(token, `/repos/${full}/git/commits/${ref.object.sha}`);
  const entries: { path: string; mode: string; type: 'blob'; sha: string | null }[] = [];
  const json = { 'Content-Type': 'application/json' };
  for (let i = 0; i < changes.length; i += 4) {
    const part = changes.slice(i, i + 4);
    entries.push(...await Promise.all(part.map(async (c) => {
      const path = safePath(c.path);
      if (c.content === null) return { path, mode: '100644', type: 'blob' as const, sha: null };
      const blob = await github<{ sha: string }>(token, `/repos/${full}/git/blobs`, { method: 'POST', headers: json, body: JSON.stringify({ content: c.content, encoding: 'utf-8' }) });
      return { path, mode: modes[path] || '100644', type: 'blob' as const, sha: blob.sha };
    })));
  }
  const tree = await github<{ sha: string }>(token, `/repos/${full}/git/trees`, { method: 'POST', headers: json, body: JSON.stringify({ base_tree: base.tree.sha, tree: entries }) });
  const commit = await github<{ sha: string; html_url: string }>(token, `/repos/${full}/git/commits`, { method: 'POST', headers: json, body: JSON.stringify({ message, tree: tree.sha, parents: [ref.object.sha] }) });
  await github(token, `/repos/${full}/git/refs/heads/${encPath(branch)}`, { method: 'PATCH', headers: json, body: JSON.stringify({ sha: commit.sha }) });
  void notifyDone({ kind: 'text', title: 'GitHub commit successful', body: `Committed ${changes.length} change${changes.length === 1 ? '' : 's'} to ${full} (${branch}).`, route: '/deployments' });
  return { sha: commit.sha, url: commit.html_url };
}

export async function listCloudAgentRuns(token: string, full: string): Promise<Run[]> {
  const j = await github<{ workflow_runs: { id: number; name: string; display_title?: string; status: string; conclusion: string | null; head_branch: string; head_sha: string; html_url: string; run_number: number; created_at: string; event: string }[] }>(token, `/repos/${full}/actions/workflows/monygist-agent.yml/runs?per_page=10`);
  return (j.workflow_runs || []).map((r) => ({ id: r.id, name: r.name, title: r.display_title || r.name, status: r.status, conclusion: r.conclusion, branch: r.head_branch, sha: r.head_sha, url: r.html_url, number: r.run_number, created: r.created_at, event: r.event }));
}
export const cancelWorkflowRun = (token: string, full: string, runId: number) => github<void>(token, `/repos/${full}/actions/runs/${runId}/cancel`, { method: 'POST' });
export const rerunWorkflow = (token: string, full: string, runId: number) => github<void>(token, `/repos/${full}/actions/runs/${runId}/rerun`, { method: 'POST' });

export async function listRuns(token: string, full: string, branch?: string): Promise<Run[]> {
  const j = await github<{ workflow_runs: { id: number; name: string; display_title?: string; status: string; conclusion: string | null; head_branch: string; head_sha: string; html_url: string; run_number: number; created_at: string; event: string }[] }>(token, `/repos/${full}/actions/runs?per_page=8${branch ? `&branch=${enc(branch)}` : ''}`);
  return j.workflow_runs.map((r) => ({ id: r.id, name: r.name, title: r.display_title || r.name, status: r.status, conclusion: r.conclusion, branch: r.head_branch, sha: r.head_sha, url: r.html_url, number: r.run_number, created: r.created_at, event: r.event }));
}
export async function runJobs(token: string, full: string, runId: number): Promise<Job[]> {
  const j = await github<{ jobs: { id: number; name: string; status: string; conclusion: string | null; steps?: Step[] }[] }>(token, `/repos/${full}/actions/runs/${runId}/jobs?per_page=30`);
  return j.jobs.map((x) => ({ id: x.id, name: x.name, status: x.status, conclusion: x.conclusion, steps: x.steps ?? [] }));
}
/** The text log of one job. GitHub answers with a redirect to a signed file; if the browser cannot follow it, the caller falls back to step names. */
export async function jobLog(token: string, full: string, jobId: number): Promise<string> {
  const r = await fetch(`${API}/repos/${full}/actions/jobs/${jobId}/logs`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`Job log unavailable (${r.status}).`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  try { const files = unzipSync(bytes); const logs = Object.entries(files).filter(([name]) => /\.txt$/i.test(name)).sort(([a],[b])=>a.localeCompare(b)).map(([name,data])=>`===== ${name} =====\n${strFromU8(data)}`); if(logs.length)return logs.join('\n\n').slice(-120000); } catch { /* GitHub may return a plain-text body or an unsupported archive. */ }
  return new TextDecoder().decode(bytes).slice(-120000);
}
export const rerunFailed = (token: string, full: string, runId: number) => github<void>(token, `/repos/${full}/actions/runs/${runId}/rerun-failed-jobs`, { method: 'POST' });

export async function listDeployments(token: string, full: string): Promise<GhDeployment[]> {
  const list = await github<{ id: number; environment: string; ref: string; sha: string; created_at: string }[]>(token, `/repos/${full}/deployments?per_page=6`);
  return await Promise.all(list.map(async (d) => {
    let state = 'pending'; let target = ''; let log = '';
    try { const s = (await github<{ state: string; target_url?: string; log_url?: string; environment_url?: string }[]>(token, `/repos/${full}/deployments/${d.id}/statuses?per_page=1`))[0]; if (s) { state = s.state; target = s.environment_url || s.target_url || ''; log = s.log_url || s.target_url || ''; } } catch { /* status unknown */ }
    return { id: d.id, env: d.environment, ref: d.ref, sha: d.sha, created: d.created_at, state, target, log };
  }));
}

/** Install the repo-owned MonyGist worker only when absent; workflow belongs on default branch and script on target branch. */
export async function ensureMonyGistAgent(token: string, full: string, branch?: string, opts: { upgradeWorkflow?: boolean } = {}): Promise<{ installed: boolean; branch: string }> {
  const repo = await github<Repo>(token, `/repos/${full}`); const ref = branch || repo.default_branch; const workflowRef=repo.default_branch;
  const getFile = async (file: string, readRef: string): Promise<{ sha: string; text: string } | null> => { try { const d = await github<{ sha: string; content: string; encoding: string }>(token, `/repos/${full}/contents/${encPath(file)}?ref=${enc(readRef)}`); return { sha: d.sha, text: d.encoding === 'base64' ? from64(d.content) : d.content }; } catch (e) { if (e instanceof Error && /404|Not Found/i.test(e.message)) return null; throw e; } };
  const putFile = async (file: string, content: string, writeRef: string, existing: { sha: string; text: string } | null) => { const bytes = new TextEncoder().encode(content); let binary=''; for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000)); const body={message:`Install MonyGist cloud agent (${file})`,content:btoa(binary),branch:writeRef,...(existing?{sha:existing.sha}:{})}; await github<void>(token, `/repos/${full}/contents/${encPath(file)}`, { method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body) }); };
  const workflowPath='.github/workflows/monygist-agent.yml', scriptPath='scripts/monygist-agent.mjs'; const workflow=await getFile(workflowPath,workflowRef), script=await getFile(scriptPath,ref);
  if(workflow && !workflow.text.includes('node scripts/monygist-agent.mjs')) throw new Error('The default branch already has a different monygist-agent.yml workflow. It was not overwritten; review it or rename it before requesting a cloud repair.');
  if(script && !script.text.includes('MonyGist managed cloud coding runner')) throw new Error('A non-MonyGist script already exists at scripts/monygist-agent.mjs. It was not overwritten or executed. Review/remove it before enabling the cloud agent.');
  if(!script) await putFile(scriptPath,agentScriptTemplate,ref,null);
  if(!workflow) await putFile(workflowPath,agentWorkflowTemplate,workflowRef,null);
  else if(opts.upgradeWorkflow && !workflow.text.includes('POTHUB_NOTIFY_TOKEN')) await putFile(workflowPath,agentWorkflowTemplate,workflowRef,workflow);
  return { installed: !workflow || !script, branch: ref };
}

export const JOB_ALERT_SECRET = 'POTHUB_NOTIFY_TOKEN';
export const JOB_ALERT_URL_VAR = 'POTHUB_NOTIFY_URL';

/**
 * Turns on "tell me when it finishes" for this repository's GitHub jobs (Pro). The backend signs a token for this account and repo;
 * it is stored as a write-only Actions secret next to the backend address, and the cloud-agent and Codelab-command workflows get
 * the notify step. After that a finished job pushes a notification even when the app is closed.
 */
export async function enableJobAlerts(token: string, full: string): Promise<void> {
  const { token: alertToken, url } = await requestSite<{ token: string; url: string }>('/api/agent/notify-token', { repo: full }, 20_000);
  await ensureMonyGistAgent(token, full, undefined, { upgradeWorkflow: true });
  // The Codelab command workflow is upgraded only when it is ours; a different workflow of that name is left alone.
  try {
    const repo = await github<Repo>(token, `/repos/${full}`); const path = '.github/workflows/monygist-codelab-command.yml';
    const f = await github<{ sha: string; content: string; encoding: string }>(token, `/repos/${full}/contents/${encPath(path)}?ref=${enc(repo.default_branch)}`);
    const text = f.encoding === 'base64' ? from64(f.content) : f.content;
    if (text.includes('MONYGIST_COMMAND') && !text.includes('POTHUB_NOTIFY_TOKEN')) {
      const bytes = new TextEncoder().encode(codelabCommandWorkflowTemplate); let binary = ''; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      await github<void>(token, `/repos/${full}/contents/${encPath(path)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Add Pothub job alerts to the Codelab command workflow', content: btoa(binary), branch: repo.default_branch, sha: f.sha }) });
    }
  } catch { /* not installed yet (it is installed with the alert step on first use) or not ours */ }
  const vars = await listGithubRepoVariables(token, full);
  if (vars.some((v) => v.name === JOB_ALERT_URL_VAR)) await updateGithubRepoVariable(token, full, JOB_ALERT_URL_VAR, url); else await createGithubRepoVariable(token, full, JOB_ALERT_URL_VAR, url);
  await putGithubRepoSecret(token, full, JOB_ALERT_SECRET, alertToken);
}
export async function disableJobAlerts(token: string, full: string): Promise<void> {
  await deleteGithubRepoSecret(token, full, JOB_ALERT_SECRET).catch(() => undefined);
  await deleteGithubRepoVariable(token, full, JOB_ALERT_URL_VAR).catch(() => undefined);
}

/** Install a bounded command workflow on the default branch and dispatch commands to a selected branch. */
export async function dispatchCodelabCommand(token:string,full:string,branch:string,command:string,enginePreset:'minimal'|'termux'|'android'|'flutter'|'full'='minimal'):Promise<{queued:true;workflowUrl:string;branch:string;dispatchedAt:number}> {
  if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(full))throw new Error('Invalid repository name.');
  if(!/^[A-Za-z0-9_./-]{1,120}$/.test(branch)||branch.includes('..'))throw new Error('Invalid branch name.');
  const clean=command.trim();if(!clean||clean.length>4000)throw new Error('Remote command must be between 1 and 4,000 characters.');if(!['minimal','termux','android','flutter','full'].includes(enginePreset))throw new Error('Select a supported remote engine preset.')
  const repo=await github<Repo>(token,`/repos/${full}`);const defaultBranch=repo.default_branch;
  const workflowPath='.github/workflows/monygist-codelab-command.yml';
  let existing:{sha:string;text:string}|null=null;
  try{const f=await github<{sha:string;content:string;encoding:string}>(token,`/repos/${full}/contents/${encPath(workflowPath)}?ref=${enc(defaultBranch)}`);existing={sha:f.sha,text:f.encoding==='base64'?from64(f.content):f.content};}catch(e){if(!(e instanceof Error)||!/404|Not Found/i.test(e.message))throw e;}
  if(existing&&!existing.text.includes('MONYGIST_COMMAND'))throw new Error('A different Codelab command workflow already exists. It was not overwritten; inspect it before running remote commands.');
  if(!existing||(!existing.text.includes('engine_preset')&&existing.text.includes('MonyGist Codelab remote command'))){const bytes=new TextEncoder().encode(codelabCommandWorkflowTemplate);let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));await github<void>(token,`/repos/${full}/contents/${encPath(workflowPath)}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:existing?'Upgrade MonyGist Codelab remote toolchain presets':'Install MonyGist Codelab command workflow',content:btoa(binary),branch:defaultBranch,...(existing?{sha:existing.sha}:{})})});}
  const dispatchedAt=Date.now();await github<void>(token,`/repos/${full}/actions/workflows/monygist-codelab-command.yml/dispatches`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ref:branch,inputs:{command:clean,engine_preset:enginePreset}})});
  return {queued:true,workflowUrl:`https://github.com/${full}/actions/workflows/monygist-codelab-command.yml`,branch,dispatchedAt};
}
export async function latestCodelabCommandRun(token:string,full:string,branch:string,after:number):Promise<Run|null>{
  const j=await github<{workflow_runs:{id:number;name:string;display_title?:string;status:string;conclusion:string|null;head_branch:string;head_sha:string;html_url:string;run_number:number;created_at:string;event:string}[]}>(token,`/repos/${full}/actions/workflows/monygist-codelab-command.yml/runs?per_page=10`);
  const r=(j.workflow_runs||[]).filter(x=>x.event==='workflow_dispatch'&&x.head_branch===branch&&new Date(x.created_at).getTime()>=after-60_000).sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime())[0];
  return r?{id:r.id,name:r.name,title:r.display_title||r.name,status:r.status,conclusion:r.conclusion,branch:r.head_branch,sha:r.head_sha,url:r.html_url,number:r.run_number,created:r.created_at,event:r.event}:null;
}
export async function workflowRunStatus(token:string,full:string,runId:number):Promise<{status:string;conclusion:string|null;url:string}>{const j=await github<{status:string;conclusion:string|null;html_url:string}>(token,`/repos/${full}/actions/runs/${runId}`);return{status:j.status,conclusion:j.conclusion,url:j.html_url};}

/** Dispatch the repo-owned cloud repair workflow. It runs even after the mobile/web app closes. */
export async function dispatchMonyGistAgent(token: string, full: string, task: string, branch?: string): Promise<{ queued: true; installed: boolean }> {
  const repo = full.split('/'); if (repo.length !== 2 || repo.some((x) => !/^[A-Za-z0-9_.-]+$/.test(x))) throw new Error('Invalid repository identifier.');
  const clean = task.trim(); if (!clean || clean.length > 12_000) throw new Error('Agent task must be between 1 and 12,000 characters.');
  const setup = await ensureMonyGistAgent(token,full,branch); const ref=setup.branch;
  const [vars,secrets]=await Promise.all([listGithubRepoVariables(token,full),listGithubRepoSecrets(token,full)]);
  const provider=vars.find(v=>v.name==='MONYGIST_PROVIDER')?.value?.trim().toLowerCase()||'';
  const model=vars.find(v=>v.name==='MONYGIST_MODEL')?.value?.trim()||'';
  const secretNames=new Set(secrets.map(s=>s.name));
  const hasKey=secretNames.has('MONYGIST_API_KEY')||provider.split(',').some(p=>secretNames.has(`MONYGIST_${p.trim().toUpperCase()}_API_KEY`));
  if(!provider||!model||!hasKey)throw new Error('Cloud agent is installed, but not configured. Open Deployments → GitHub → MonyGist Cloud Agent and save the provider, model and API key.');
  await requestSite<{ queued: boolean }>('/api/agent/cloud-dispatch', { repo: full, branch: ref, task: clean, githubToken: token }, 30_000);
  return { queued: true, installed: setup.installed };
}
/** Dispatch a repository-owned workflow with workflow_dispatch, after validating the workflow identifier and branch. */
export async function dispatchGithubWorkflow(token: string, full: string, workflow: string, branch?: string): Promise<void> {
  if (!/^[A-Za-z0-9_.-]{1,120}$/.test(workflow) || workflow.includes('..')) throw new Error('Invalid workflow filename or ID.');
  if (branch && !/^[A-Za-z0-9_./-]{1,120}$/.test(branch)) throw new Error('Invalid branch name.');
  const ref = branch || (await github<Repo>(token, `/repos/${full}`)).default_branch;
  await github<void>(token, `/repos/${full}/actions/workflows/${enc(workflow)}/dispatches`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref }) });
}

const VARIABLE_NAME = /^[A-Z_][A-Z0-9_]{0,63}$/i;
const SECRETISH = /(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|PRIVATE|AUTH|CERT|COOKIE)/i;
/** Repository Actions variables CRUD. */
export type GithubActionVariable = { name: string; value: string; created_at?: string; updated_at?: string };
export async function listGithubRepoVariables(token: string, full: string): Promise<GithubActionVariable[]> {
  const out: GithubActionVariable[] = []; let page = 1;
  while (page <= 10) { const res = await github<{ variables: GithubActionVariable[]; total_count: number }>(token, `/repos/${full}/actions/variables?per_page=100&page=${page}`); out.push(...(res.variables || [])); if (!res.variables?.length || out.length >= (res.total_count || 0)) break; page++; }
  return out;
}
export async function createGithubRepoVariable(token: string, full: string, name: string, value: string): Promise<void> {
  if (!VARIABLE_NAME.test(name)) throw new Error('Invalid GitHub Actions variable name.');
  if (value.length > 48_000) throw new Error('Variable value exceeds GitHub’s 48 KB limit.');
  await github<void>(token, `/repos/${full}/actions/variables`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, value }) });
}
export async function updateGithubRepoVariable(token: string, full: string, name: string, value: string): Promise<void> {
  if (!VARIABLE_NAME.test(name)) throw new Error('Invalid GitHub Actions variable name.');
  if (value.length > 48_000) throw new Error('Variable value exceeds GitHub’s 48 KB limit.');
  await github<void>(token, `/repos/${full}/actions/variables/${enc(name)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, value }) });
}
export async function deleteGithubRepoVariable(token: string, full: string, name: string): Promise<void> { await github<void>(token, `/repos/${full}/actions/variables/${enc(name)}`, { method: 'DELETE' }); }
/** Lists secret metadata only; GitHub never returns existing secret values. */
export async function listGithubRepoSecrets(token: string, full: string): Promise<{ name: string; created_at?: string; updated_at?: string }[]> {
  const out: { name: string; created_at?: string; updated_at?: string }[] = []; let page = 1;
  while (page <= 10) { const res = await github<{ secrets: typeof out; total_count: number }>(token, `/repos/${full}/actions/secrets?per_page=100&page=${page}`); out.push(...(res.secrets || [])); if (!res.secrets?.length || out.length >= (res.total_count || 0)) break; page++; }
  return out;
}
export async function putGithubRepoSecret(token: string, full: string, name: string, value: string): Promise<void> {
  if (!VARIABLE_NAME.test(name)) throw new Error('Invalid GitHub Actions secret name.');
  if (!value) throw new Error('Secret value cannot be empty.');
  const key = await github<{ key: string; key_id: string }>(token, `/repos/${full}/actions/secrets/public-key`);
  const sodium = (await import('libsodium-wrappers-sumo')).default; await sodium.ready;
  const sealed = sodium.crypto_box_seal(value, sodium.from_base64(key.key, sodium.base64_variants.ORIGINAL));
  await github<void>(token, `/repos/${full}/actions/secrets/${enc(name)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ encrypted_value: sodium.to_base64(sealed, sodium.base64_variants.ORIGINAL), key_id: key.key_id }) });
}
export async function deleteGithubRepoSecret(token: string, full: string, name: string): Promise<void> { await github<void>(token, `/repos/${full}/actions/secrets/${enc(name)}`, { method: 'DELETE' }); }
/** Legacy setter retained for existing callers; now permits non-secret names only. */
export async function setGithubRepoVariable(token: string, full: string, name: string, value: string): Promise<void> {
  if (!VARIABLE_NAME.test(name) || SECRETISH.test(name)) throw new Error('Variable name is invalid or looks sensitive. Use GitHub Secrets for sensitive values.');
  try { await updateGithubRepoVariable(token, full, name, value); }
  catch (e) { if (!(e instanceof Error) || !/404|Not Found/i.test(e.message)) throw e; await createGithubRepoVariable(token, full, name, value); }
}

export type GithubEnvironment = { id: number; name: string; html_url?: string; created_at?: string; updated_at?: string };
export async function listGithubEnvironments(token: string, full: string): Promise<GithubEnvironment[]> {
  const result = await github<{ environments: GithubEnvironment[] }>(token, `/repos/${full}/environments?per_page=100`);
  return result.environments || [];
}
const envPath = (full: string, environment: string) => `/repos/${full}/environments/${enc(environment)}`;
export async function listGithubEnvironmentVariables(token: string, full: string, environment: string): Promise<GithubActionVariable[]> {
  const result = await github<{ variables: GithubActionVariable[] }>(token, `${envPath(full,environment)}/variables?per_page=100`);
  return result.variables || [];
}
export async function createGithubEnvironmentVariable(token:string,full:string,environment:string,name:string,value:string):Promise<void>{
  if(!VARIABLE_NAME.test(name))throw new Error('Invalid GitHub environment variable name.');
  await github<void>(token,`${envPath(full,environment)}/variables`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,value})});
}
export async function updateGithubEnvironmentVariable(token:string,full:string,environment:string,name:string,value:string):Promise<void>{
  if(!VARIABLE_NAME.test(name))throw new Error('Invalid GitHub environment variable name.');
  await github<void>(token,`${envPath(full,environment)}/variables/${enc(name)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,value})});
}
export async function deleteGithubEnvironmentVariable(token:string,full:string,environment:string,name:string):Promise<void>{await github<void>(token,`${envPath(full,environment)}/variables/${enc(name)}`,{method:'DELETE'});}
export async function listGithubEnvironmentSecrets(token:string,full:string,environment:string):Promise<{name:string;created_at?:string;updated_at?:string}[]> {
  const result=await github<{secrets:{name:string;created_at?:string;updated_at?:string}[]}>(token,`${envPath(full,environment)}/secrets?per_page=100`);return result.secrets||[];
}
export async function putGithubEnvironmentSecret(token:string,full:string,environment:string,name:string,value:string):Promise<void>{
  if(!VARIABLE_NAME.test(name))throw new Error('Invalid GitHub environment secret name.');if(!value)throw new Error('Secret value cannot be empty.');
  const key=await github<{key:string;key_id:string}>(token,`${envPath(full,environment)}/secrets/public-key`);
  const sodium=(await import('libsodium-wrappers-sumo')).default;await sodium.ready;
  const sealed=sodium.crypto_box_seal(value,sodium.from_base64(key.key,sodium.base64_variants.ORIGINAL));
  await github<void>(token,`${envPath(full,environment)}/secrets/${enc(name)}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({encrypted_value:sodium.to_base64(sealed,sodium.base64_variants.ORIGINAL),key_id:key.key_id})});
}
export async function deleteGithubEnvironmentSecret(token:string,full:string,environment:string,name:string):Promise<void>{await github<void>(token,`${envPath(full,environment)}/secrets/${enc(name)}`,{method:'DELETE'});}

/** Creates an environment (or leaves it unchanged if it already exists). */
export async function createGithubEnvironment(token: string, full: string, environment: string): Promise<void> {
  if (!/^[A-Za-z0-9][A-Za-z0-9 _.\-]{0,254}$/.test(environment)) throw new Error('Environment names may use letters, numbers, spaces, dots, dashes and underscores.');
  await github<void>(token, envPath(full, environment), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) });
}
export async function deleteGithubEnvironment(token: string, full: string, environment: string): Promise<void> {
  await github<void>(token, envPath(full, environment), { method: 'DELETE' });
}

// File contents never change for a given blob id, so a blob that was read once is kept for the session. This makes repeat reads instant.
const blobCache = new Map<string, string | null>(); let blobChars = 0;
/** Reads one file by its Git blob id (works for files over 1 MB). Returns null for binary or unreadable files. */
export async function readBlobText(token: string, full: string, sha: string): Promise<string | null> {
  const key = `${full}@${sha}`;
  if (blobCache.has(key)) return blobCache.get(key) ?? null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const d = await github<{ content?: string; encoding?: string }>(token, `/repos/${full}/git/blobs/${sha}`);
      if (typeof d.content !== 'string') break;
      const bytes = d.encoding === 'base64' ? Uint8Array.from(atob(d.content.replace(/\s/g, '')), (c) => c.charCodeAt(0)) : new TextEncoder().encode(d.content);
      const text = bytes.includes(0) ? null : new TextDecoder().decode(bytes);
      if (blobChars > 40_000_000) { blobCache.clear(); blobChars = 0; }
      blobCache.set(key, text); blobChars += text?.length ?? 0;
      return text;
    } catch { /* retry once */ }
  }
  return null;
}
