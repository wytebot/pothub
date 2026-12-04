// Remote release signing for MonyGist Android builds. The release keystore lives only in this server's environment.
// A build job in the user's repository builds with a throw-away key, then uploads the finished APK/AAB here to be re-signed:
// the key never enters any repository. Two proofs are required on every upload:
//   1. a ticket minted by /api/android/ticket for a signed-in, allowed account and one specific repository, and
//   2. GitHub's OIDC token for the running job, whose repository must equal the ticket's repository.
// Needs on the host: JDK 17+ (jarsigner), Android build-tools (zipalign, apksigner) and `zip`.
import { spawn } from 'node:child_process';
import { createHmac, createHash, createPublicKey, timingSafeEqual, verify } from 'node:crypto';
import { createReadStream, createWriteStream, promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const AUDIENCE = 'monygist-android-signing';
const ISSUER = 'https://token.actions.githubusercontent.com';
const JWKS_URL = `${ISSUER}/.well-known/jwks`;
export const TICKET_MINUTES = 30;
type Env = Record<string, string | undefined>;
const b64 = (x: string) => Buffer.from(x).toString('base64url');
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
export const repoKey = (r: string) => String(r || '').trim().toLowerCase();

export function signingKeystore(env: Env = process.env) {
  const keystoreBase64 = String(env.ANDROID_KEYSTORE_BASE64 || '').replace(/\s+/g, '');
  const storePassword = String(env.ANDROID_KEYSTORE_PASSWORD || '');
  const keyAlias = String(env.ANDROID_KEY_ALIAS || '');
  if (!keystoreBase64 || !storePassword || !keyAlias) return null;
  return { keystoreBase64, storePassword, keyAlias, keyPassword: String(env.ANDROID_KEY_PASSWORD || '') || storePassword };
}

/** Who may get builds signed: listed e-mails, or anyone signed in only when ANDROID_SIGNING_OPEN=true. Default is nobody. */
export function accountAllowed(who: { email?: string; emailVerified: boolean }, env: Env = process.env): { ok: true } | { ok: false; error: string } {
  const list = String(env.ANDROID_SIGNING_ALLOWED_EMAILS || '').split(/[,\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (list.length) return who.emailVerified && who.email && list.includes(who.email.toLowerCase()) ? { ok: true } : { ok: false, error: 'This account is not allowed to sign Android builds.' };
  if (String(env.ANDROID_SIGNING_OPEN || '').toLowerCase() === 'true') return who.emailVerified ? { ok: true } : { ok: false, error: 'Verify your e-mail address to sign Android builds.' };
  return { ok: false, error: 'Release signing is not enabled on this server. Set ANDROID_SIGNING_ALLOWED_EMAILS (or ANDROID_SIGNING_OPEN=true).' };
}

function ticketSecret(env: Env) {
  const explicit = String(env.ANDROID_SIGNING_TICKET_SECRET || '').trim();
  if (explicit.length >= 16) return explicit;
  const ks = signingKeystore(env);
  if (!ks) throw new Error('Signing is not configured on the server.');
  return createHash('sha256').update(`monygist-android-ticket:${ks.storePassword}:${ks.keyAlias}`).digest('hex');
}
const sign = (body: string, env: Env) => createHmac('sha256', ticketSecret(env)).update(body).digest('base64url');

export function makeTicket(uid: string, repository: string, env: Env = process.env, now = Date.now()) {
  const body = b64(JSON.stringify({ u: uid, r: repoKey(repository), e: now + TICKET_MINUTES * 60_000 }));
  return { ticket: `${body}.${sign(body, env)}`, expiresAt: now + TICKET_MINUTES * 60_000 };
}
export function readTicket(ticket: string, env: Env = process.env, now = Date.now()): { uid: string; repo: string } | null {
  const [body, sig, extra] = String(ticket || '').split('.');
  if (!body || !sig || extra !== undefined || body.length > 600) return null;
  try {
    const want = Buffer.from(sign(body, env)); const got = Buffer.from(sig);
    if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
    const c = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { u?: string; r?: string; e?: number };
    if (!c.u || !c.r || !(Number(c.e) > now)) return null;
    return { uid: c.u, repo: c.r };
  } catch { return null; }
}
export const validRepository = (r: unknown): r is string => typeof r === 'string' && REPO.test(r.trim()) && r.trim().split('/').every((x) => x !== '.' && x !== '..');

let jwksCache: { keys: Record<string, unknown>[]; at: number } = { keys: [], at: 0 };
async function githubKeys(force = false) {
  if (!force && jwksCache.keys.length && Date.now() - jwksCache.at < 3_600_000) return jwksCache.keys;
  const r = await fetch(JWKS_URL, { signal: AbortSignal.timeout(6_000) });
  if (!r.ok) throw new Error('GitHub signing keys are unavailable.');
  jwksCache = { keys: ((await r.json()) as { keys?: Record<string, unknown>[] }).keys || [], at: Date.now() };
  return jwksCache.keys;
}
const part = (p: string) => JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
export interface ActionsClaims { repository: string; event_name?: string; run_id?: string; aud?: string | string[]; iss?: string; exp?: number; nbf?: number }
/** Verifies a GitHub Actions OIDC token (RS256 signature, issuer, audience, expiry). */
export async function verifyActionsToken(token: string, now = Date.now() / 1000): Promise<ActionsClaims | null> {
  const [h, p, s, extra] = String(token || '').split('.');
  if (!h || !p || !s || extra !== undefined) return null;
  try {
    const head = part(h); if (head.alg !== 'RS256' || !head.kid) return null;
    let jwk = (await githubKeys()).find((k) => k.kid === head.kid);
    if (!jwk) jwk = (await githubKeys(true)).find((k) => k.kid === head.kid);
    if (!jwk) return null;
    if (!verify('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk as never, format: 'jwk' }), Buffer.from(s, 'base64url'))) return null;
    const c = part(p) as ActionsClaims;
    const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
    if (c.iss !== ISSUER || !aud.includes(AUDIENCE) || !(Number(c.exp) > now - 5) || (c.nbf && c.nbf > now + 60) || !c.repository) return null;
    return c;
  } catch { return null; }
}

function run(cmd: string, args: string[], env: Env, timeoutMs = 300_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'pipe'] });
    let err = ''; child.stderr.on('data', (d: Buffer) => { err = (err + d.toString()).slice(-600); });
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(`${cmd} timed out.`)); }, timeoutMs);
    child.on('error', (e) => { clearTimeout(timer); reject(new Error(`${cmd} is not available on the signing server (${e.message}).`)); });
    child.on('close', (code) => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(`${cmd} failed: ${err.replace(/\s+/g, ' ').trim().slice(0, 300) || `exit ${code}`}`)); });
  });
}
const tool = (name: string, env: Env) => (env.ANDROID_BUILD_TOOLS_DIR ? join(env.ANDROID_BUILD_TOOLS_DIR, name) : name);

/** Re-signs `input` with the release key and writes `output`. APK: zipalign + apksigner (v1/v2/v3). AAB: jarsigner. */
export async function signArtifact(kind: 'apk' | 'aab', input: string, output: string, dir: string, env: Env = process.env): Promise<void> {
  const ks = signingKeystore(env); if (!ks) throw new Error('Signing is not configured on the server.');
  const ksFile = join(dir, 'release.keystore');
  await fs.writeFile(ksFile, Buffer.from(ks.keystoreBase64, 'base64'), { mode: 0o600 });
  const secrets = { MG_KS_PASS: ks.storePassword, MG_KEY_PASS: ks.keyPassword };
  if (kind === 'apk') {
    const aligned = join(dir, 'aligned.apk');
    await run(tool('zipalign', env), ['-f', '-p', '4', input, aligned], {});
    await run(tool('apksigner', env), ['sign', '--ks', ksFile, '--ks-key-alias', ks.keyAlias, '--ks-pass', 'env:MG_KS_PASS', '--key-pass', 'env:MG_KEY_PASS', '--out', output, aligned], secrets);
    await run(tool('apksigner', env), ['verify', '--verbose', output], {});
  } else {
    const work = join(dir, 'work.aab'); await fs.copyFile(input, work);
    await run('zip', ['-q', '-d', work, 'META-INF/*.SF', 'META-INF/*.RSA', 'META-INF/*.DSA', 'META-INF/*.EC'], {}).catch(() => undefined); // nothing to remove is fine
    await run('jarsigner', ['-keystore', ksFile, '-storepass:env', 'MG_KS_PASS', '-keypass:env', 'MG_KEY_PASS', '-sigalg', 'SHA256withRSA', '-digestalg', 'SHA-256', '-signedjar', output, work, ks.keyAlias], secrets);
    await run('jarsigner', ['-verify', output], {});
  }
}

function receive(req: IncomingMessage, file: string, max: number): Promise<void> {
  return new Promise((resolve, reject) => {
    let size = 0; const out = createWriteStream(file, { mode: 0o600 });
    req.on('data', (c: Buffer) => { size += c.length; if (size > max) { out.destroy(); reject(new Error('File too large')); req.unpipe(out); req.resume(); } });
    req.pipe(out); out.on('finish', () => resolve()); out.on('error', reject); req.on('error', reject);
  });
}

let busy = 0;
const recent = new Map<string, number[]>();
const tooMany = (key: string, max: number) => { const now = Date.now(); const t = (recent.get(key) ?? []).filter((x) => now - x < 60_000); t.push(now); recent.set(key, t); return t.length > max; };

/** POST /api/android/sign?kind=apk|aab with the unsigned file as the body. Replies with the signed file. */
export async function handleSign(req: IncomingMessage, res: ServerResponse, fail: (status: number, body: unknown) => void, env: Env = process.env): Promise<void> {
  const kind = new URL(req.url ?? '/', 'http://localhost').searchParams.get('kind');
  if (kind !== 'apk' && kind !== 'aab') return fail(400, { error: 'kind must be apk or aab.' });
  if (!signingKeystore(env)) return fail(503, { error: 'Signing is not configured on the server.' });
  const bearer = /^Bearer (.+)$/.exec(String(req.headers.authorization ?? ''));
  const claims = bearer ? await verifyActionsToken(bearer[1]) : null;
  if (!claims) return fail(401, { error: 'A valid GitHub Actions identity token is required.' });
  const ticket = readTicket(String(req.headers['x-signing-ticket'] ?? ''), env);
  if (!ticket) return fail(403, { error: 'The signing ticket is missing, invalid or expired. Start the build again from MonyGist.' });
  if (ticket.repo !== repoKey(claims.repository)) return fail(403, { error: 'The signing ticket belongs to a different repository.' });
  if (claims.event_name !== 'workflow_dispatch') return fail(403, { error: 'Only manually started builds are signed.' });
  if (tooMany(`sign:${ticket.repo}`, 12)) return fail(429, { error: 'Too many signing requests for this repository. Wait a minute.' });
  const max = Math.max(1, Number(env.ANDROID_SIGNING_MAX_MB || 300)) * 1024 * 1024;
  if (Number(req.headers['content-length'] || 0) > max) return fail(413, { error: 'The file is too large to sign.' });
  if (busy >= 2) return fail(503, { error: 'The signing server is busy. Try again in a minute.' });
  busy++;
  const dir = await fs.mkdtemp(join(tmpdir(), 'mg-sign-'));
  try {
    const input = join(dir, `in.${kind}`), output = join(dir, `out.${kind}`);
    try { await receive(req, input, max); } catch (e) { return fail(413, { error: e instanceof Error ? e.message : 'Upload failed.' }); }
    try { await signArtifact(kind, input, output, dir, env); } catch (e) { return fail(422, { error: e instanceof Error ? e.message.replace(/pass[^ ]*/gi, '[redacted]') : 'Signing failed.' }); }
    const size = (await fs.stat(output)).size;
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': size, 'Cache-Control': 'no-store' });
    await new Promise<void>((resolve, reject) => { const s = createReadStream(output); s.on('error', reject); res.on('close', () => resolve()); s.pipe(res); });
  } finally { busy--; await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined); }
}
