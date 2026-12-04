import test from 'node:test';
import assert from 'node:assert/strict';
import { accountAllowed, makeTicket, readTicket, signingKeystore, validRepository, verifyActionsToken } from './androidSigning.ts';

const env = { ANDROID_KEYSTORE_BASE64: 'abc', ANDROID_KEYSTORE_PASSWORD: 'secret-pass', ANDROID_KEY_ALIAS: 'k' };

test('ticket is bound to the repository, case-insensitively, and expires', () => {
  const { ticket } = makeTicket('uid1', 'Me/App', env, 1_000);
  assert.deepEqual(readTicket(ticket, env, 2_000), { uid: 'uid1', repo: 'me/app' });
  assert.equal(readTicket(ticket, env, 1_000 + 31 * 60_000), null);
  assert.equal(readTicket(ticket + 'x', env, 2_000), null);
  assert.equal(readTicket(ticket, { ...env, ANDROID_KEYSTORE_PASSWORD: 'other-pass' }, 2_000), null);
});
test('accounts: denied by default, e-mail list or explicit open mode', () => {
  const who = { email: 'Me@x.com', emailVerified: true };
  assert.equal(accountAllowed(who, {}).ok, false);
  assert.equal(accountAllowed(who, { ANDROID_SIGNING_ALLOWED_EMAILS: 'me@x.com' }).ok, true);
  assert.equal(accountAllowed(who, { ANDROID_SIGNING_ALLOWED_EMAILS: 'you@x.com' }).ok, false);
  assert.equal(accountAllowed({ ...who, emailVerified: false }, { ANDROID_SIGNING_OPEN: 'true' }).ok, false);
  assert.equal(accountAllowed(who, { ANDROID_SIGNING_OPEN: 'true' }).ok, true);
});
test('keystore settings and repository names are validated', async () => {
  assert.equal(signingKeystore({}), null);
  assert.equal(signingKeystore(env)?.keyPassword, 'secret-pass');
  assert.equal(validRepository('a/b'), true); assert.equal(validRepository('../b'), false); assert.equal(validRepository(5), false);
  assert.equal(await verifyActionsToken('a.b'), null);
});
