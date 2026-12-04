export const runLabel = (r) => r.status === 'completed'
  ? (r.conclusion === 'success' ? 'Succeeded' : r.conclusion === 'cancelled' ? 'Cancelled' : 'Failed')
  : r.status === 'in_progress' ? 'Running' : 'Queued';

export const runOutput = (r) => r.title.match(/\b(apk|aab|both)\b/i)?.[1]?.toUpperCase() || '—';
export const runType = (r) => r.title.match(/\b(release|debug)\b/i)?.[1] || '—';

export function runDuration(r, now = Date.now()) {
  if (r.status !== 'completed' && r.status !== 'in_progress') return '—';
  const start = Date.parse(r.startedAt || r.createdAt);
  const end = r.status === 'completed' ? Date.parse(r.updatedAt || r.createdAt) : now;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '—';
  const sec = Math.floor((end - start) / 1000);
  return sec < 60 ? `${sec}s` : sec < 3600 ? `${Math.floor(sec / 60)}m ${sec % 60}s` : `${Math.floor(sec / 3600)}h ${Math.floor(sec % 3600 / 60)}m`;
}
