import { applyCors, bodyOf, limited, reply } from './_lib/http.js';
import { verifyIdToken } from './_lib/auth.js';
import { reserveFreeBuild, finishFreeBuild, reconcileFreeBuilds, FREE_FORGE_BUILDS } from './_lib/firebase-admin.js';

const fail = (req, res, status, error) => reply(req, res, status, { error });
const cleanRef = (value) => String(value || '').trim().slice(0, 100);
export function validateWebSource(value) { try { const u = new URL(String(value || '').trim()); const h=u.hostname.toLowerCase().replace(/^\[|\]$/g,''); const blocked=h==='localhost'||h.endsWith('.localhost')||h.endsWith('.local')||h==='::1'||h.startsWith('fe80:')||h.startsWith('fc')||h.startsWith('fd'); const v4=h.split('.').map(Number); const private4=v4.length===4&&v4.every(n=>Number.isInteger(n)&&n>=0&&n<=255)&&(v4[0]===0||v4[0]===10||v4[0]===127||v4[0]===169&&v4[1]===254||v4[0]===172&&v4[1]>=16&&v4[1]<=31||v4[0]===192&&v4[1]===168||v4[0]>=224); if (u.protocol !== 'https:' || u.username || u.password || u.hash || blocked || private4) return null; return u.toString().slice(0, 2048); } catch { return null; } }
export function parsePublicGithubUrl(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { return null; }
  if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password || url.search || url.hash) return null;
  const parts = url.pathname.replace(/\.git$/, '').split('/').filter(Boolean);
  if (parts.length !== 2 || !/^[A-Za-z0-9_.-]+$/.test(parts[0]) || !/^[A-Za-z0-9_.-]+$/.test(parts[1])) return null;
  return `${parts[0]}/${parts[1]}`;
}
export const isPremium = (who) => {
  const c = who?.claims || who?.customClaims || {};
  const rawUntil = Number(c.pothubProUntil || 0);
  const until = rawUntil > 1e11 ? rawUntil : rawUntil * 1000;
  const premiumFlag = c.premium === true || c.pothubPro === true || c.plan === 'pro' || c.pothubPlan === 'pro';
  return premiumFlag && (!until || until > Date.now());
};
export default async function handler(req, res) {
  let reservedUid = '', reservedId = '';
  if (req.method === 'OPTIONS') { applyCors(req, res); res.statusCode = 204; return res.end(); }
  if (req.method !== 'POST') return fail(req, res, 405, 'POST only.');
  try {
    const who = await verifyIdToken(req.headers.authorization);
    if (!who) return fail(req, res, 401, 'Sign in again to run Forge.');
    const premium = isPremium(who);
    if (!premium && limited(`forge-free-dispatch:${who.uid}`, 8)) return fail(req, res, 429, 'Free Forge dispatch limit reached. Wait a minute and retry.');
    if (limited(`forge-dispatch:${who.uid}`, 2)) return fail(req, res, 429, 'Forge dispatch limit reached: maximum 2 requests per rolling minute. Wait at least one minute and retry.');
    const body = bodyOf(req) || {};
    const directRepo = String(body.repository || '').trim();
    const repository = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(directRepo) ? directRepo : parsePublicGithubUrl(body.repositoryUrl);
    const sourceUrl = validateWebSource(body.sourceUrl);
    const appLinkDomain = validateWebSource(body.appLinkDomain);
    const projectType = ['auto', 'node', 'flutter', 'android', 'react-native', 'capacitor', 'capacitor-url', 'twa'].includes(body.projectType) ? body.projectType : 'auto';
    if (body.appLinkDomain && projectType !== 'capacitor' && projectType !== 'auto') return fail(req, res, 400, 'App Links domain wiring is supported for Capacitor or Auto-detect builds only.');
    if (!repository && !(['capacitor-url','twa'].includes(projectType) && sourceUrl)) return fail(req, res, 400, 'Provide a valid GitHub repository or a secure HTTPS website URL for URL-based Android engines.');
    const output = ['auto', 'web', 'apk', 'aab', 'apk-and-aab'].includes(body.output) ? body.output : 'auto';
    if (!premium && !['apk','aab','apk-and-aab'].includes(output)) return fail(req, res, 403, 'Free builds must select APK or APK + AAB output. Web and Auto output require Premium. Free accounts receive 5 successful Android package builds.');
    if (['capacitor-url','twa'].includes(projectType) && output === 'web') return fail(req, res, 400, 'URL wrapper engines only support Android package output.');
    const nativeFeatures = Array.isArray(body.nativeFeatures) ? body.nativeFeatures.filter(x => ['camera','location','push','local-notifications','biometrics','files','share','haptics','network','clipboard','auth-audit'].includes(x)).slice(0,11) : [];
    const qualityOptions = Array.isArray(body.qualityOptions) ? body.qualityOptions.filter(x => ['tests','lint','release','debug','audit','mapping','signing'].includes(x)).slice(0,7) : ['tests','lint','release','debug'];
    if (['aab','apk-and-aab'].includes(output) && !qualityOptions.includes('release')) return fail(req, res, 400, 'AAB output requires the Release build preference to be enabled.');
    if (output === 'apk' && !qualityOptions.includes('release') && !qualityOptions.includes('debug')) return fail(req, res, 400, 'Select Debug APK or Release APK in build preferences.');
    const requestSummary = String(body.requestSummary || '').slice(0,500);
    const ref = cleanRef(body.ref);
    if (ref && (!/^[A-Za-z0-9._\/-]+$/.test(ref) || ref.startsWith('-') || ref.includes('..') || ref.includes('//'))) return fail(req, res, 400, 'Branch, tag, or commit contains unsupported characters.');
    const repo = String(process.env.POTHUB_FORGE_REPOSITORY || '').trim();
    const token = String(process.env.POTHUB_FORGE_GITHUB_TOKEN || '').trim();
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || !token) return fail(req, res, 503, 'Forge dispatch is not configured. Set POTHUB_FORGE_REPOSITORY and POTHUB_FORGE_GITHUB_TOKEN on the backend.');
    const apiHeaders = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (repository) {
      const check = await fetch(`https://api.github.com/repos/${repository}`, { headers: apiHeaders, signal: AbortSignal.timeout(8000) });
      if (!check.ok) return fail(req, res, 400, 'Repository could not be verified or the Forge token cannot read it. Check the URL, visibility, and token access.');
      const meta = await check.json();
      if (meta.private === true && !meta.permissions?.pull) return fail(req, res, 403, 'The configured Forge token cannot read this private repository. Grant read access or choose a public repository.');
    }
    if (!premium) { const qrun=await fetch(`https://api.github.com/repos/${repo}/actions/workflows/pothub-forge-free-worker.yml/runs?per_page=100`,{headers:apiHeaders,signal:AbortSignal.timeout(8000)});if(!qrun.ok)return fail(req,res,502,'Could not reconcile previous free builds before reserving another slot. Retry shortly.');const qrows=(await qrun.json()).workflow_runs||[];await reconcileFreeBuilds(who.uid,qrows);reservedUid=who.uid;reservedId=await reserveFreeBuild(who.uid,output); }
    const dispatch = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/pothub-forge-free-worker.yml/dispatches`, {
      method: 'POST', headers: { ...apiHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: String(process.env.POTHUB_FORGE_BRANCH || 'main'), inputs: { repository: repository || '', source_url: sourceUrl || '', app_link_domain: appLinkDomain || '', ref, project_type: projectType, output, native_features: nativeFeatures.join(','), quality_options: qualityOptions.join(','), request_summary: requestSummary, request_user_id: premium ? '' : who.uid, request_reservation: premium ? '' : reservedId } }), signal: AbortSignal.timeout(10000),
    });
    if (dispatch.status !== 204) {
      if (reservedId) await finishFreeBuild(reservedUid, reservedId, 'failed', { reason: `GitHub dispatch rejected (${dispatch.status})` }).catch(() => {});
      const detail = dispatch.status === 404 ? 'Forge workflow not found. Install the Pothub Forge workflow in the configured repository.' : dispatch.status === 403 ? 'GitHub token needs Actions write permission on the Pothub Forge repository.' : `GitHub dispatch failed (${dispatch.status}).`;
      return fail(req, res, 502, detail);
    }
    return reply(req, res, 202, { status: 'queued', repository: repository || sourceUrl, projectType, output, workflowUrl: `https://github.com/${repo}/actions`, message: premium ? 'Cloud build queued. Follow the GitHub Actions run for live steps and logs. APK/AAB artifacts are attached to a successful run.' : 'Cloud build queued. Failed builds do not consume your 5 free successful APK/AAB build slots.', freeBuildLimit: premium ? null : FREE_FORGE_BUILDS, reservationId: premium ? null : reservedId });
  } catch (e) {
    // A transport timeout can happen after GitHub accepted the dispatch; keep the reservation until reconciliation or expiry.
    const message = String(e?.message || '');
    if (/Free successful-build quota reached/i.test(message)) return fail(req, res, 403, message);
    if (/Firebase Admin service account/i.test(message)) return fail(req, res, 503, message);
    return fail(req, res, 502, e?.name === 'TimeoutError' ? 'Forge dispatch timed out. Try again shortly.' : 'Forge dispatch failed unexpectedly. Try again shortly.');
  }
}
