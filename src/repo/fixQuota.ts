import { request } from '../security/api';

/** The account's automatic-fix allowance. Free accounts get a fixed number of committed fixes; Premium is unlimited (`limit` and `remaining` are null). */
export type FixQuota = { premium: boolean; used: number; limit: number | null; remaining: number | null };
export type FixReservation = FixQuota & { reservationId: string };

export const getFixQuota = () => request<FixQuota>('/api/fixes/quota');
/** Takes one fix just before a commit. Rejects with the server's message when none is left. */
export const reserveFix = () => request<FixReservation>('/api/fixes/reserve', {});
/** Gives the fix back when the commit failed. */
export const refundFix = (reservationId: string) => request<FixQuota>('/api/fixes/refund', { reservationId });
/** Marks the fix as committed; it can no longer be refunded. */
export const confirmFix = (reservationId: string, sha: string) => request<{ confirmed: true }>('/api/fixes/confirm', { reservationId, sha });

export const isUnlimited = (q: FixQuota | null) => !!q?.premium;
export const fixesLeft = (q: FixQuota | null): number | null => (q === null ? null : q.premium ? Infinity : q.remaining ?? 0);
export const quotaLabel = (q: FixQuota | null): string => q === null ? '' : q.premium ? 'Premium · unlimited fixes' : `${q.remaining ?? 0} of ${q.limit ?? 0} free fixes left`;
