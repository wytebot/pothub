import { applyCors, limited, reply } from '../_lib/http.js';
import { verifyIdToken } from '../_lib/auth.js';
import { unzipSync, strFromU8 } from 'fflate';

const fail = (req, res, status, error) => reply(req, res, status, { error });
const pro = (who) => {
  const c = who?.claims || {};
  const until = Number(c.pothubProUntil || 0);
  const end = until > 1e11 ? until : until * 1000;
  return (c.premium === true || c.pothubPro === true || c.plan === 'pro' || c.pothubPlan === 'pro') && (!end || end > Date.now());
};
const secretName = '(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|passwd|secret|database[_-]?url|db[_-]?url|private[_-]?key|credential|auth|jwt|cookie|session|token|access[_-]?key)';
const secretValue = `(?:"[^"]*"|'[^']*'|[^\\s"'&,;]+)`;
const redactPattern = new RegExp(`((?:["']?${secretName}["']?)\\s*[:=]\\s*)${secretValue}`, 'gi');
/** Redact credentials and private keys before any build logs are sent to the client. */
export function redactLog(value) {
  return String(value || '')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED PRIVATE KEY BLOCK]')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, '[REDACTED GITHUB TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9._~+\/-]{16,}/gi, 'Bearer [REDACTED]')
    .replace(redactPattern, '$1[REDACTED]');
}
const tail = (text, max = 16_000) => redactLog(text.length > max ? text.slice(-max) : text);
/** Preflight ZIP central-directory sizes to avoid decompressing oversized log archives. */
export function safeLogZip(bytes, maxTotal = 10 * 1024 * 1024, maxEntries = 100) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 22) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = Math.max(0, bytes.length - 65_557); let eocd = -1;
  for (let i = bytes.length - 22; i >= start; i--) if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return false;
  const entries = view.getUint16(eocd + 10, true), centralSize = view.getUint32(eocd + 12, true), centralOffset = view.getUint32(eocd + 16, true);
  if (entries > maxEntries || centralOffset + centralSize > eocd || centralOffset > bytes.length) return false;
  let offset = centralOffset, total = 0;
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > bytes.length || view.getUint32(offset, true) !== 0x02014b50) return false;
    const uncompressed = view.getUint32(offset + 24, true), nameLength = view.getUint16(offset + 28, true), extraLength = view.getUint16(offset + 30, true), commentLength = view.getUint16(offset + 32, true);
    if (uncompressed === 0xffffffff) return false;
    total += uncompressed; if (total > maxTotal) return false;
    offset += 46 + nameLength + extraLength + commentLength;
    if (offset > centralOffset + centralSize) return false;
  }
  return offset === centralOffset + centralSize;
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') { applyCors(req, res); res.statusCode = 204; return res.end(); }
  if (req.method !== 'GET') return fail(req, res, 405, 'GET only.');
  try {
    const who = await verifyIdToken(req.headers.authorization);
    if (!who) return fail(req, res, 401, 'Sign in again to inspect cloud build logs.');
    if (limited(`forge-run-detail:${who.uid}`, 30)) return fail(req, res, 429, 'Log inspection limit reached. Wait a minute and retry.');
    const runId = String(req.query?.runId || '');
    if (!/^\d{1,20}$/.test(runId)) return fail(req, res, 400, 'Invalid build run ID.');
    const repo = String(process.env.POTHUB_FORGE_REPOSITORY || '').trim();
    const token = String(process.env.POTHUB_FORGE_GITHUB_TOKEN || '').trim();
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !token) return fail(req, res, 503, 'Forge log inspection is not configured. Check existing POTHUB_FORGE settings.');
    const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    const base = `https://api.github.com/repos/${repo}/actions/runs/${runId}`;
    const [runResponse, jobsResponse, artifactsResponse] = await Promise.all([
      fetch(base, { headers, signal: AbortSignal.timeout(8000) }),
      fetch(`${base}/jobs?per_page=20`, { headers, signal: AbortSignal.timeout(8000) }),
      fetch(`${base}/artifacts?per_page=20`, { headers, signal: AbortSignal.timeout(8000) }).catch(() => null),
    ]);
    if (!runResponse.ok) return fail(req, res, 404, 'Build run not found or inaccessible.');
    if (!pro(who)) { const runOwnerTitle = String((await runResponse.clone().json().catch(() => ({})))?.display_title || ''); if (!runOwnerTitle.startsWith(`Forge ${who.uid} ·`)) return fail(req, res, 403, 'This build is not in your free build history.'); }
    if (!jobsResponse.ok) return fail(req, res, 502, 'Could not read build job timeline.');
    const [meta, jobsData, artifactsData] = await Promise.all([
      runResponse.json(), jobsResponse.json(), artifactsResponse?.ok ? artifactsResponse.json().catch(() => ({ artifacts: [] })) : Promise.resolve({ artifacts: [] }),
    ]);
    const jobs = (jobsData.jobs || []).map(j => ({
      id: j.id, name: j.name, status: j.status, conclusion: j.conclusion,
      steps: (j.steps || []).map(s => ({ name: s.name, status: s.status, conclusion: s.conclusion, number: s.number })),
    }));
    let logs = '';
    const failed = (jobsData.jobs || []).filter(j => j.conclusion && ['failure', 'timed_out', 'startup_failure'].includes(j.conclusion));
    const logJob = failed[0] || (jobsData.jobs || []).find(j => j.status === 'completed') || (jobsData.jobs || [])[0];
    if (logJob) {
      const job = logJob;
      const response = await fetch(`https://api.github.com/repos/${repo}/actions/jobs/${job.id}/logs`, { headers, signal: AbortSignal.timeout(6000) }).catch(() => null);
      if (response?.ok) {
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.length <= 15 * 1024 * 1024 && safeLogZip(bytes)) {
          try {
            const entries = unzipSync(bytes);
            logs = Object.entries(entries).filter(([path, data]) => /\.txt$/i.test(path) && data.length < 2 * 1024 * 1024).map(([path, data]) => `--- ${path} ---\n${strFromU8(data)}`).join('\n\n');
          } catch { logs = new TextDecoder().decode(bytes).slice(-8000); }
        } else logs = 'Job logs exceeded the safe inspection limits. Open the GitHub Actions run for the full logs.';
      } else logs = 'Job logs could not be retrieved from GitHub. Open the Actions run for the full logs.';
    } else logs = 'No job logs were available for this run.';
    const title = meta.display_title || meta.name || `Forge build #${meta.run_number}`;
    const sourceMatch = title.match(/Forge\s+([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@([^\s·]+)/i);
    const failedSteps = jobs.flatMap(j => j.steps.filter(s => s.conclusion && ['failure', 'timed_out', 'startup_failure'].includes(s.conclusion)).map(s => `${j.name} › ${s.name}`));
    const error = failedSteps.length ? `Failed at ${failedSteps.join(', ')}.` : meta.conclusion === 'failure' ? 'The cloud build failed. Inspect the log excerpt for the reported cause.' : `Run status: ${meta.status}${meta.conclusion ? ` (${meta.conclusion})` : ''}.`;
    const artifacts = (artifactsData.artifacts || []).map(a => ({ id: a.id, name: a.name, sizeBytes: a.size_in_bytes, expiresAt: a.expires_at, expired: a.expired }));
    return reply(req, res, 200, { id: meta.id, title, status: meta.status, conclusion: meta.conclusion, url: meta.html_url, repository: sourceMatch?.[1] || '', ref: sourceMatch?.[2] || '', branch: meta.head_branch, createdAt: meta.created_at, jobs, artifacts, failedSteps, error, log: tail(logs) });
  } catch (e) {
    return fail(req, res, 502, e?.name === 'TimeoutError' ? 'Build log request timed out. Retry.' : 'Could not read build logs.');
  }
}
