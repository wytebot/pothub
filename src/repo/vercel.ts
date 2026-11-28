// Client for the Vercel bridge (api/vercel/*). The Vercel token lives only on this device.
import { getDeviceSecret, setDeviceSecret, removeDeviceSecret } from '../vault/vault';
import { requestSite } from '../security/api';
import type { LogLine } from './buildLog';

export interface VcProject { id: string; name: string; team: string; framework: string; repo: string }
export interface VcDeployment { id: string; url: string; state: string; target: string; created: number; ready: number; sha: string; message: string; branch: string; repo: string }

const KEY = 'vercel-pat';

/** Personal access token kept encrypted in browser IndexedDB or Android secure storage. */
export interface VcSession { access: string }
export async function loadVercelSession(): Promise<VcSession | null> { const access = await getDeviceSecret(KEY); return access ? { access } : null; }
export const saveVercelSession = (s: VcSession) => setDeviceSecret(KEY, s.access);
export const saveVercelToken = (token: string) => setDeviceSecret(KEY, token.trim());
export const clearVercelToken = () => removeDeviceSecret(KEY);
export async function loadVercelToken(): Promise<string> { return (await loadVercelSession())?.access || ''; }
/** Disconnect removes the local PAT. Revoke it separately in Vercel token settings. */
export async function signOutVercel(): Promise<{ oauthRevoked: false; personalToken: boolean }> {
  const s = await loadVercelSession(); if (!s) return { oauthRevoked: false, personalToken: false };
  await clearVercelToken(); return { oauthRevoked: false, personalToken: true };
}

export const vcProjects = (token: string) => requestSite<{ projects: VcProject[] }>('/api/vercel/projects', { token }).then((r) => r.projects);
export const vcDeployments = (token: string, p: VcProject) => requestSite<{ deployments: VcDeployment[] }>('/api/vercel/deployments', { token, projectId: p.id, team: p.team }).then((r) => r.deployments);
export const vcEvents = (token: string, p: VcProject, deploymentId: string) => requestSite<{ lines: LogLine[] }>('/api/vercel/events', { token, team: p.team, deploymentId }, 40_000).then((r) => r.lines);

export const isFailed = (state: string) => /^(error|failed|canceled|cancelled)$/i.test(state);
export const isBuilding = (state: string) => /^(building|queued|initializing|deploying)$/i.test(state);

const SAFE_VARIABLE = /^[A-Z_][A-Z0-9_]{0,63}$/i;
const SENSITIVE_VARIABLE = /(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|PRIVATE|AUTH|CERT|COOKIE)/i;
/** Writes only non-sensitive Vercel project environment variables. Access tokens remain on-device and are sent directly to Vercel. */
export async function setVercelProjectVariable(token: string, projectId: string, teamId: string, name: string, value: string, targets: ('production'|'preview'|'development')[] = ['production','preview','development']): Promise<void> {
  if (!SAFE_VARIABLE.test(name) || SENSITIVE_VARIABLE.test(name)) throw new Error('Variable name is invalid or appears sensitive. Use Vercel Environment Variables UI for secrets.');
  if (!projectId || value.length > 5000 || !targets.length) throw new Error('Invalid Vercel variable request.');
  await requestSite<{ saved: boolean }>('/api/vercel/variables', { token, projectId, team: teamId, name, value, targets });
}

export interface VcEnvVariable { id: string; key: string; type: string; targets: string[]; value?: string; createdAt: number; updatedAt: number; comment: string }
export type VcEnvType = 'plain'|'sensitive'|'encrypted';
export const vcEnvList = (token: string, projectId: string, team: string) => requestSite<{ variables: VcEnvVariable[] }>('/api/vercel/env-list', { token, projectId, team }).then(r => r.variables);
export const vcEnvCreate = (token: string, projectId: string, team: string, name: string, value: string, type: VcEnvType, targets: string[], comment = '') => requestSite('/api/vercel/env-create', { token, projectId, team, name, value, type, targets, comment });
export const vcEnvUpdate = (token: string, projectId: string, team: string, envId: string, name: string, value: string, type: VcEnvType, targets: string[], comment = '', changeType = false) => requestSite('/api/vercel/env-update', { token, projectId, team, envId, name, value, type, targets, comment, changeType });
export const vcRedeploy = (token: string, p: VcProject) => requestSite<{ id: string; url: string; state: string }>('/api/vercel/redeploy', { token, projectId: p.id, name: p.name, team: p.team }, 40_000);
export const vcEnvDelete = (token: string, projectId: string, team: string, envId: string) => requestSite('/api/vercel/env-delete', { token, projectId, team, envId });
