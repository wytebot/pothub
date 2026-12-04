import { randomUUID } from 'node:crypto';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { adminApp } from './adminApp';
import { billingStatus } from './billing';
import type { Identity } from './identity';

// Free accounts get a fixed number of automatic fixes (a fix that is committed to the repository), for the life of the account. Premium is unlimited.
// A fix is reserved just before it is committed, confirmed once the commit exists, and refunded when the commit fails, so a failed attempt costs nothing.
const parsed = Number(process.env.FREE_FIX_LIMIT);
export const FREE_FIX_LIMIT = Number.isInteger(parsed) && parsed >= 0 ? parsed : 5;
export const REFUND_WINDOW_MS = 30 * 60 * 1000;
const db = () => getFirestore(adminApp());

export type FixQuota = { premium: boolean; used: number; limit: number | null; remaining: number | null };
export type FixReservation = FixQuota & { reservationId: string };
export const PREMIUM_RESERVATION = 'premium';

export const fixQuotaView = (premium: boolean, used: number): FixQuota => premium
  ? { premium: true, used: 0, limit: null, remaining: null }
  : { premium: false, used, limit: FREE_FIX_LIMIT, remaining: Math.max(0, FREE_FIX_LIMIT - used) };
const usedOf = (d: Record<string, unknown> | undefined) => Math.max(0, Math.min(FREE_FIX_LIMIT, Math.floor(Number(d?.used ?? 0)) || 0));

export async function fixQuotaStatus(who: Identity): Promise<FixQuota> {
  if ((await billingStatus(who)).premium) return fixQuotaView(true, 0);
  return fixQuotaView(false, usedOf((await db().doc(`fixQuota/${who.uid}`).get()).data()));
}

/** Takes one free fix. Throws FIX_QUOTA_REACHED (with the quota attached) when none is left. */
export async function reserveFix(who: Identity): Promise<FixReservation> {
  if ((await billingStatus(who)).premium) return { ...fixQuotaView(true, 0), reservationId: PREMIUM_RESERVATION };
  const quotaRef = db().doc(`fixQuota/${who.uid}`); const id = randomUUID(); const resRef = db().doc(`fixReservations/${id}`);
  return db().runTransaction(async (tx) => {
    const used = usedOf((await tx.get(quotaRef)).data());
    if (used >= FREE_FIX_LIMIT) throw Object.assign(new Error('FIX_QUOTA_REACHED'), { quota: fixQuotaView(false, used) });
    const now = Date.now();
    tx.set(quotaRef, { used: used + 1, updatedAt: Timestamp.fromMillis(now) }, { merge: true });
    tx.create(resRef, { uid: who.uid, status: 'reserved', createdAt: Timestamp.fromMillis(now), expiresAt: Timestamp.fromMillis(now + 90 * 24 * 60 * 60 * 1000) });
    return { ...fixQuotaView(false, used + 1), reservationId: id };
  });
}

/** Gives a reserved fix back. Only an unconfirmed reservation of this account, made in the last 30 minutes, can be refunded, and only once. */
export async function refundFix(who: Identity, reservationId: string): Promise<FixQuota> {
  if (reservationId === PREMIUM_RESERVATION) return fixQuotaStatus(who);
  if (!/^[0-9a-f-]{36}$/i.test(reservationId)) throw new Error('Unknown fix reservation.');
  const quotaRef = db().doc(`fixQuota/${who.uid}`); const resRef = db().doc(`fixReservations/${reservationId}`);
  return db().runTransaction(async (tx) => {
    const [res, quota] = await Promise.all([tx.get(resRef), tx.get(quotaRef)]);
    const r = res.data(); const used = usedOf(quota.data());
    if (!r || r.uid !== who.uid) throw new Error('Unknown fix reservation.');
    if (r.status !== 'reserved') return fixQuotaView(false, used);   // already confirmed or refunded: nothing to give back
    const created = r.createdAt instanceof Timestamp ? r.createdAt.toMillis() : 0;
    if (Date.now() - created > REFUND_WINDOW_MS) throw new Error('This fix can no longer be refunded.');
    tx.update(resRef, { status: 'refunded', updatedAt: Timestamp.now() });
    tx.set(quotaRef, { used: Math.max(0, used - 1), updatedAt: Timestamp.now() }, { merge: true });
    return fixQuotaView(false, Math.max(0, used - 1));
  });
}

/** Marks a reservation as committed so it can no longer be refunded. */
export async function confirmFix(who: Identity, reservationId: string, sha: string): Promise<{ confirmed: true }> {
  if (reservationId === PREMIUM_RESERVATION) return { confirmed: true };
  if (!/^[0-9a-f-]{36}$/i.test(reservationId)) throw new Error('Unknown fix reservation.');
  const resRef = db().doc(`fixReservations/${reservationId}`);
  await db().runTransaction(async (tx) => {
    const r = (await tx.get(resRef)).data();
    if (!r || r.uid !== who.uid) throw new Error('Unknown fix reservation.');
    if (r.status === 'reserved') tx.update(resRef, { status: 'committed', sha: /^[0-9a-f]{7,64}$/i.test(sha) ? sha : '', updatedAt: Timestamp.now() });
  });
  return { confirmed: true };
}
