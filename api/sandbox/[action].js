// Firebase-authenticated gateway to the separately deployed persistent sandbox runner.
import { applyCors, bodyOf, limited, reply } from '../_lib/http.js';
import { verifyIdToken } from '../_lib/auth.js';
const fail = (req, res, status, error) => reply(req, res, status, { error });
const pro = (who) => { const c = who?.claims || {}; const raw = Number(c.pothubProUntil || 0); const until = raw > 1e11 ? raw : raw * 1000; return (c.premium === true || c.pothubPro === true || c.plan === 'pro' || c.pothubPlan === 'pro') && (!until || until > Date.now()); };
const runnerConfig = () => { const url = String(process.env.ENGINE_RUNNER_URL || '').trim().replace(/\/$/, ''); const token = String(process.env.ENGINE_RUNNER_TOKEN || '').trim(); if (!/^https:\/\//i.test(url) || !token) return null; return { url, token }; };
export const config = { maxDuration: 120 };
export default async function handler(req, res) {
  if (req.method === 'OPTIONS') { applyCors(req, res); res.statusCode = 204; return res.end(); }
  try {
    const who = await verifyIdToken(req.headers.authorization); if (!who) return fail(req, res, 401, 'Sign in to use the persistent sandbox.');
    if (!pro(who)) return fail(req, res, 403, 'Persistent command sandbox is a Pro feature.');
    const action = String(req.query?.action || ''); if (!['create', 'sync', 'exec', 'close'].includes(action) || req.method !== 'POST') return fail(req, res, 404, 'Unknown sandbox action.');
    if (limited(`sandbox-session:${who.uid}`, action === 'exec' ? 30 : 5)) return fail(req, res, 429, 'Sandbox request limit reached. Try again shortly.');
    const cfg = runnerConfig(); if (!cfg) return fail(req, res, 503, 'Persistent sandbox runner is not deployed/configured. Set ENGINE_RUNNER_URL and ENGINE_RUNNER_TOKEN on the API server.');
    const body = bodyOf(req); const payload = action === 'create' || action === 'sync' ? { archive: body.archive, id: body.id, owner: who.uid } : action === 'exec' ? { id: body.id, owner: who.uid, command: body.command } : { id: body.id, owner: who.uid };
    if ((action === 'create' || action === 'sync') && (typeof body.archive !== 'string' || body.archive.length > 8_500_000)) return fail(req, res, 400, 'A project ZIP under 6 MB is required.');
    if (action === 'sync' && typeof body.id !== 'string') return fail(req, res, 400, 'Session ID is required for sync.');
    if (action === 'exec' && (typeof body.id !== 'string' || typeof body.command !== 'string' || body.command.length > 4000)) return fail(req, res, 400, 'Session ID and command (up to 4000 characters) are required.');
    if (action === 'close' && typeof body.id !== 'string') return fail(req, res, 400, 'Session ID is required.');
    const upstream = await fetch(`${cfg.url}/session/${action}`, { method: 'POST', headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(action === 'exec' ? 100_000 : action === 'create' ? 100_000 : 25_000) });
    if (action !== 'exec' || !upstream.ok || !upstream.body) { const raw = await upstream.text(); let data; try { data = JSON.parse(raw); } catch { data = { error: raw || `Runner returned ${upstream.status}` }; } return reply(req, res, upstream.status, data); }
    res.statusCode = upstream.status; res.setHeader('Content-Type', 'text/event-stream; charset=utf-8'); res.setHeader('Cache-Control', 'no-store, no-transform'); res.setHeader('X-Accel-Buffering', 'no'); applyCors(req, res);
    const reader = upstream.body.getReader(); res.on('close', () => { try { reader.cancel(); } catch {} }); while (!res.destroyed) { const { done, value } = await reader.read(); if (done) break; res.write(Buffer.from(value)); } if (!res.destroyed) res.end();
  } catch (e) { return fail(req, res, 502, e?.name === 'TimeoutError' ? 'Sandbox runner timed out. Retry.' : 'Sandbox runner could not be reached. Check its deployment and private network configuration.'); }
}
