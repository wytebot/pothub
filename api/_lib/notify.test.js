import { describe, expect, it, beforeAll } from 'vitest';
import { describeJob, makeNotifyToken, readNotifyToken, repoKey } from './notify.js';

beforeAll(() => { process.env.JOB_NOTIFY_SECRET = 'test-secret-0123456789'; });

describe('job alert tokens', () => {
  it('round-trips the account and repository', () => {
    expect(readNotifyToken(makeNotifyToken('u1', 'Owner/Repo'))).toEqual({ uid: 'u1', repo: 'owner/repo' });
  });
  it('rejects tampered, expired and malformed tokens', () => {
    const t = makeNotifyToken('u1', 'o/r');
    const [body] = t.split('.');
    expect(readNotifyToken(`${body}.AAAA`)).toBeNull();
    expect(readNotifyToken(`${t}x`)).toBeNull();
    expect(readNotifyToken(t, Date.now() + 200 * 86_400_000)).toBeNull();
    expect(readNotifyToken('a.b.c')).toBeNull();
    expect(readNotifyToken('')).toBeNull();
  });
  it('a token for one repository does not match another', () => {
    expect(readNotifyToken(makeNotifyToken('u1', 'o/a')).repo).not.toBe(repoKey('o/b'));
  });
});

describe('job alert text', () => {
  it('describes each status for both workflows', () => {
    expect(describeJob({ status: 'success', workflow: 'agent', repo: 'o/r', branch: 'main' }).title).toBe('Cloud repair finished');
    expect(describeJob({ status: 'failure', workflow: 'command', repo: 'o/r' }).title).toBe('Remote command failed');
    expect(describeJob({ status: 'weird', workflow: 'agent', repo: 'o/r' })).toBeNull();
  });
});
