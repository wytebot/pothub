import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { FREE_FIX_LIMIT, fixQuotaView } from './fixQuota';

test('free accounts start with five fixes', () => {
  const q = fixQuotaView(false, 0);
  assert.equal(FREE_FIX_LIMIT, 5); assert.equal(q.limit, 5); assert.equal(q.remaining, 5); assert.equal(q.premium, false);
});
test('remaining counts down and never goes below zero', () => {
  assert.equal(fixQuotaView(false, 2).remaining, 3);
  assert.equal(fixQuotaView(false, 5).remaining, 0);
  assert.equal(fixQuotaView(false, 99).remaining, 0);
});
test('premium is unlimited', () => {
  const q = fixQuotaView(true, 99);
  assert.equal(q.premium, true); assert.equal(q.limit, null); assert.equal(q.remaining, null); assert.equal(q.used, 0);
});
