// Job alerts for GitHub Actions jobs: a signed token lets a finished workflow ask Pothub to push a notification to its owner.
// The token is stored in the repository as a write-only Actions secret (POTHUB_NOTIFY_TOKEN). It carries only the account id,
// the repository and an expiry, so it can do nothing except send "your job finished" pushes for that repository.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const TOKEN_DAYS = 180;
const b64 = (x) => Buffer.from(x).toString('base64url');

function secret() {
  const explicit = String(process.env.JOB_NOTIFY_SECRET || '').trim();
  if (explicit.length >= 16) return explicit;
  // No extra setup needed: derive a private signing key from the Firebase service account that is already configured.
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '';
  if (!raw) throw new Error('Job alerts need JOB_NOTIFY_SECRET (any random string of 16+ characters) or FIREBASE_SERVICE_ACCOUNT in the Vercel environment.');
  return createHash('sha256').update(`pothub-job-notify:${raw}`).digest('hex');
}
const sign = (body) => createHmac('sha256', secret()).update(body).digest('base64url');
export const repoKey = (repo) => String(repo || '').trim().toLowerCase();

export function makeNotifyToken(uid, repo, now = Date.now()) {
  const body = b64(JSON.stringify({ u: String(uid), r: repoKey(repo), e: now + TOKEN_DAYS * 86_400_000 }));
  return `${body}.${sign(body)}`;
}

/** Returns { uid, repo } for a valid, unexpired token, else null. */
export function readNotifyToken(token, now = Date.now()) {
  const [body, sig, extra] = String(token || '').split('.');
  if (!body || !sig || extra !== undefined || body.length > 600) return null;
  try {
    const want = Buffer.from(sign(body)); const got = Buffer.from(sig);
    if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
    const c = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!c.u || !c.r || !(c.e > now)) return null;
    return { uid: String(c.u), repo: String(c.r) };
  } catch { return null; }
}

const STATUS = {
  success: { agent: 'Cloud repair finished', command: 'Remote command finished', tone: 'finished successfully' },
  failure: { agent: 'Cloud repair needs attention', command: 'Remote command failed', tone: 'failed' },
  cancelled: { agent: 'Cloud repair was cancelled', command: 'Remote command was cancelled', tone: 'was cancelled' },
};
export function describeJob({ status, workflow, repo, branch }) {
  const s = STATUS[String(status)] || null; if (!s) return null;
  const kind = workflow === 'command' ? 'command' : 'agent';
  const where = `${String(repo).slice(0, 100)}${branch ? ` · ${String(branch).slice(0, 80)}` : ''}`;
  return { title: s[kind], body: `${where} ${s.tone}. Tap to see the run.` };
}

// ---- push delivery (same Firestore layout the API server uses: pushTokens/{uid}/tokens/{sha256(token)}) ----
const tokenId = (token) => createHash('sha256').update(token).digest('hex');
const loadAdmin = async () => { const [{ adminApp, adminFirestore }, { getMessaging }] = await Promise.all([import('./firebase-admin.js'), import('firebase-admin/messaging')]); return { adminApp, adminFirestore, getMessaging }; };

export async function savePushToken(uid, token, platform) {
  const { adminFirestore } = await loadAdmin();
  await adminFirestore().doc(`pushTokens/${uid}/tokens/${tokenId(token)}`).set({ token, platform, updatedAt: Date.now() }, { merge: true });
}
export async function dropPushToken(uid, token) {
  const { adminFirestore } = await loadAdmin();
  await adminFirestore().doc(`pushTokens/${uid}/tokens/${tokenId(token)}`).delete().catch(() => undefined);
}
/** Sends one notification to every device the account enabled. Returns how many sends succeeded. */
export async function pushToUser(uid, { title, body, route = '/deployments', tag }) {
  const { adminApp, adminFirestore, getMessaging } = await loadAdmin();
  const snap = await adminFirestore().collection(`pushTokens/${uid}/tokens`).get();
  const origin = String(process.env.APP_ORIGIN || process.env.VITE_SITE_ORIGIN || 'https://pothub-self.vercel.app').replace(/\/$/, '');
  let sent = 0;
  for (const doc of snap.docs) {
    const token = String(doc.data().token ?? ''); if (!token) continue;
    try {
      await getMessaging(adminApp()).send({ token, notification: { title, body }, data: { route }, android: { notification: { channelId: 'pothub-jobs' } }, webpush: { notification: { title, body, icon: '/icon-192.png', badge: '/icon-192.png', tag: tag || 'pothub-github-job', renotify: false }, fcmOptions: { link: `${origin}/#${route}` } } });
      sent++;
    } catch (e) {
      const code = e?.code ?? '';
      if (/registration-token-not-registered|invalid-registration-token/i.test(code)) await doc.ref.delete().catch(() => undefined);
    }
  }
  return sent;
}
