// Android builds that run inside the user's OWN GitHub repository with the GitHub account they already connected.
// No backend settings are needed: MonyGist commits a workflow file, starts it, follows the run and downloads the APK/AAB.
import { unzipSync } from 'fflate';
import { apiServerUrl, request } from '../security/api';
import { github, from64, runJobs, jobLog, type Repo, type Run, type Job } from './github';
import workflowTemplate from '../../.github/workflows/monygist-android-build.yml?raw';

export const ANDROID_WORKFLOW_FILE = 'monygist-android-build.yml';
const WORKFLOW_PATH = `.github/workflows/${ANDROID_WORKFLOW_FILE}`;
const MARKER = 'MONYGIST_ANDROID_BUILD';
const enc = encodeURIComponent;
const encPath = (p: string) => p.split('/').map(enc).join('/');
const JSON_HEADERS = { 'Content-Type': 'application/json' };
/** Asks the MonyGist server for a short-lived ticket so its signing service will sign this repository's release build. The release key never enters the repository. */
async function remoteSigning(full: string): Promise<{ endpoint: string; ticket: string } | { note: string }> {
  const endpoint = apiServerUrl();
  if (!endpoint) return { note: 'Release signing server is not configured (VITE_API_URL); the build uses the repository secrets or a temporary key.' };
  try {
    const t = await request<{ ticket: string }>('/api/android/ticket', { repository: full }, 15_000);
    return t.ticket ? { endpoint, ticket: t.ticket } : { note: 'The signing server did not return a ticket; the build uses the repository secrets or a temporary key.' };
  } catch (e) { return { note: `Release signing is unavailable (${e instanceof Error ? e.message : 'unknown error'}); the build uses the repository secrets or a temporary key.` }; }
}
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

import { PERMISSION_KEYS, type PermissionKey, type StudioConfig } from './studioConfig';
export type AndroidPermission = PermissionKey;
export type AndroidBuildOptions = {
  output: 'apk' | 'aab' | 'both';
  buildType: 'release' | 'debug';
  appName?: string; appId?: string; versionName?: string; versionCode?: string; checks?: string[]; androidPermissions?: AndroidPermission[]; studioConfig?: StudioConfig;
};
export type AndroidBuildRun = { id: number; title: string; status: string; conclusion: string | null; url: string; createdAt: string; startedAt?: string | null; updatedAt?: string; branch: string };
export type BuildFile = { name: string; blob: Blob };

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text); let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
const explain = (e: unknown): Error => {
  const m = e instanceof Error ? e.message : String(e);
  if (/workflow.{0,40}scope|without .?workflow|refusing to allow/i.test(m)) return new Error('GitHub needs the "workflow" permission to add the build file to your repository. In Codelab, disconnect GitHub and connect it again, then accept the "workflow" permission.');
  return e instanceof Error ? e : new Error(m);
};

/** Installed GitHub access can only write workflow files if the "workflow" scope was granted (classic OAuth tokens report their scopes). */
export async function hasWorkflowPermission(token: string): Promise<boolean> {
  try {
    const r = await fetch('https://api.github.com/user', { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
    const scopes = r.headers.get('x-oauth-scopes');
    if (scopes === null) return true; // fine-grained tokens do not report scopes; GitHub will say if it is missing
    return scopes.split(',').map((s) => s.trim()).includes('workflow');
  } catch { return true; }
}

async function putWorkflow(token: string, full: string, branch: string): Promise<boolean> {
  let existing: { sha: string; text: string } | null = null;
  try {
    const f = await github<{ sha: string; content: string; encoding: string }>(token, `/repos/${full}/contents/${encPath(WORKFLOW_PATH)}?ref=${enc(branch)}`);
    existing = { sha: f.sha, text: f.encoding === 'base64' ? from64(f.content) : f.content };
  } catch (e) { if (!(e instanceof Error) || !/404|Not Found/i.test(e.message)) throw e; }
  if (existing && !existing.text.includes(MARKER)) throw new Error(`${WORKFLOW_PATH} already exists and was not created by MonyGist, so it was not overwritten. Rename or remove it, then try again.`);
  if (existing && existing.text.trim() === workflowTemplate.trim()) return false;
  try {
    await github<void>(token, `/repos/${full}/contents/${encPath(WORKFLOW_PATH)}`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ message: existing ? 'Update MonyGist Android build workflow' : 'Add MonyGist Android build workflow', content: toBase64(workflowTemplate), branch, ...(existing ? { sha: existing.sha } : {}) }) });
  } catch (e) { throw explain(e); }
  return true;
}

/** Adds or refreshes the build workflow on the default branch (so GitHub registers it) and on the branch being built. */
export async function installAndroidWorkflow(token: string, full: string, branch: string): Promise<{ defaultBranch: string; changed: boolean }> {
  const repo = await github<Repo>(token, `/repos/${full}`);
  const defaultBranch = repo.default_branch;
  let changed = await putWorkflow(token, full, defaultBranch);
  if (branch && branch !== defaultBranch) changed = (await putWorkflow(token, full, branch)) || changed;
  return { defaultBranch, changed };
}

export async function startAndroidBuild(token: string, full: string, branch: string, o: AndroidBuildOptions): Promise<{ dispatchedAt: number; branch: string; workflowUrl: string; signingNote?: string }> {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(full)) throw new Error('Invalid repository name.');
  const ref = branch || (await github<Repo>(token, `/repos/${full}`)).default_branch;
  if (!/^[A-Za-z0-9_./-]{1,120}$/.test(ref) || ref.includes('..')) throw new Error('Invalid branch name.');
  const { changed } = await installAndroidWorkflow(token, full, ref);
  const inputs: Record<string, string> = { output: o.output, build_type: o.buildType, app_name: (o.appName || '').slice(0, 80), app_id: o.appId || '', version_name: o.versionName || '', version_code: o.versionCode || '', checks: (o.checks || []).filter((c) => c === 'tests' || c === 'lint').join(','), android_permissions: (o.androidPermissions || []).filter((permission: AndroidPermission) => PERMISSION_KEYS.includes(permission)).join(',') };
  let signingNote = '';
  if (o.buildType === 'release' || o.output !== 'apk') { const sg = await remoteSigning(full); if ('ticket' in sg) { inputs.signing_endpoint = sg.endpoint; inputs.signing_ticket = sg.ticket; } else signingNote = sg.note; }
  if (o.studioConfig) { const cfg = JSON.stringify(o.studioConfig); if (cfg.length > 60000) throw new Error('The Studio settings are too large to send to GitHub. Remove some link rules or shortcuts.'); inputs.studio_config = cfg; }
  const dispatchedAt = Date.now();
  // A brand-new workflow file can take a few seconds before GitHub lets it be started.
  let lastError: unknown;
  for (let attempt = 0; attempt < (changed ? 8 : 2); attempt++) {
    try { await github<void>(token, `/repos/${full}/actions/workflows/${ANDROID_WORKFLOW_FILE}/dispatches`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ ref, inputs }) }); lastError = null; break; }
    catch (e) { lastError = e; if (!(e instanceof Error) || !/404|Not Found|422|does not have|workflow_dispatch/i.test(e.message)) throw explain(e); await sleep(2500); }
  }
  if (lastError) throw new Error(`GitHub has not registered the new build workflow yet. Wait a few seconds and press Build again. (${lastError instanceof Error ? lastError.message : 'dispatch failed'})`);
  return { dispatchedAt, branch: ref, ...(signingNote ? { signingNote } : {}), workflowUrl: `https://github.com/${full}/actions/workflows/${ANDROID_WORKFLOW_FILE}` };
}

type RawRun = { id: number; name: string; display_title?: string; status: string; conclusion: string | null; head_branch: string; html_url: string; created_at: string; run_started_at?: string | null; updated_at?: string };
const mapRun = (r: RawRun): AndroidBuildRun => ({ id: r.id, title: r.display_title || r.name, status: r.status, conclusion: r.conclusion, url: r.html_url, createdAt: r.created_at, startedAt: r.run_started_at ?? null, updatedAt: r.updated_at, branch: r.head_branch });

export async function listAndroidBuilds(token: string, full: string): Promise<AndroidBuildRun[]> {
  try {
    const j = await github<{ workflow_runs: RawRun[] }>(token, `/repos/${full}/actions/workflows/${ANDROID_WORKFLOW_FILE}/runs?per_page=15`);
    return (j.workflow_runs || []).map(mapRun);
  } catch (e) { if (e instanceof Error && /404|Not Found/i.test(e.message)) return []; throw e; }
}

export async function findStartedBuild(token: string, full: string, branch: string, after: number): Promise<AndroidBuildRun | null> {
  const runs = await listAndroidBuilds(token, full);
  return runs.filter((r) => r.branch === branch && new Date(r.createdAt).getTime() >= after - 60_000).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))[0] || null;
}

export async function buildArtifacts(token: string, full: string, runId: number): Promise<{ id: number; name: string; size: number; expired: boolean }[]> {
  const j = await github<{ artifacts: { id: number; name: string; size_in_bytes: number; expired: boolean }[] }>(token, `/repos/${full}/actions/runs/${runId}/artifacts`);
  return (j.artifacts || []).map((a) => ({ id: a.id, name: a.name, size: a.size_in_bytes, expired: a.expired }));
}

/** Downloads one artifact and unpacks it, so the APK/AAB themselves can be saved or shared. */
export async function downloadBuildFiles(token: string, full: string, artifactId: number): Promise<BuildFile[]> {
  let r: Response;
  try { r = await fetch(`https://api.github.com/repos/${full}/actions/artifacts/${artifactId}/zip`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, redirect: 'follow' }); }
  catch { throw new Error('GitHub blocked the in-app download. Use "Open run on GitHub" and download the artifact there.'); }
  if (!r.ok) throw new Error(r.status === 410 ? 'This build has expired (builds are kept for 14 days). Run it again.' : `GitHub download failed (HTTP ${r.status}).`);
  const files = unzipSync(new Uint8Array(await r.arrayBuffer()));
  const out = Object.entries(files).filter(([n]) => /\.(apk|aab)$/i.test(n)).map(([name, bytes]) => ({ name: name.split('/').pop() || name, blob: new Blob([bytes as BlobPart], { type: 'application/octet-stream' }) }));
  if (!out.length) throw new Error('The build finished but contained no APK or AAB.');
  return out;
}
export type { Run };


/** Jobs and steps of one build run, as GitHub reports them. */
export const buildRunJobs = (token: string, full: string, runId: number): Promise<Job[]> => runJobs(token, full, runId);

/** Makes a GitHub Actions log readable: no timestamps, groups shown as headings, errors marked. */
export function cleanActionsLog(raw: string): string {
  return raw.split(/\r?\n/).map((l) => l.replace(/^\uFEFF?\d{4}-\d{2}-\d{2}T[\d:.]+Z ?/, ''))
    .filter((l) => !/^##\[endgroup\]/.test(l))
    .map((l) => l.replace(/^##\[group\]/, '▶ ').replace(/^##\[error\]/, 'ERROR: ').replace(/^##\[warning\]/, 'WARNING: '))
    .join('\n');
}

/** The full log of a run (every job). Falls back to the step list when GitHub will not hand the log to the browser (for example while the run is still queued). */
export async function buildRunLog(token: string, full: string, runId: number, jobs?: Job[]): Promise<{ text: string; complete: boolean }> {
  const list = jobs ?? await runJobs(token, full, runId);
  const parts: string[] = []; let complete = true;
  for (const j of list) {
    try { parts.push(`##### Job: ${j.name} #####\n${cleanActionsLog(await jobLog(token, full, j.id))}`); }
    catch {
      complete = false;
      parts.push(`##### Job: ${j.name} (${j.conclusion || j.status}) #####\n` + (j.steps.map((s) => `${s.number}. ${s.name} — ${s.conclusion || s.status}`).join('\n') || 'No steps reported yet.') + '\n(The full text log is not available yet. It appears once the job is running or finished. Use "Open on GitHub" for the raw log.)');
    }
  }
  return { text: parts.join('\n\n') || 'No jobs have started yet.', complete };
}
