import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { finishGoogle, googleUrl, startGoogle } from '../lib/auth/google.ts';

test('Google is asked in our name and never sees the nonce itself', () => {
  const s = startGoogle('/dashboard'), url = new URL(googleUrl('x.apps.googleusercontent.com', 'https://app.growthdialer.com', s));
  assert.equal(url.searchParams.get('redirect_uri'), 'https://app.growthdialer.com/auth/google');
  assert.equal(url.searchParams.get('nonce'), createHash('sha256').update(s.nonce).digest('hex'));
  assert.ok(!url.toString().includes(s.nonce));
});
test('only the browser that asked can finish', () => {
  const s = startGoogle('/dashboard'), cookie = JSON.stringify(s);
  assert.deepEqual(finishGoogle(cookie, s.state), s);
  for (const [c, st] of [[cookie, 'other'], [undefined, s.state], ['{}', ''], ['x', s.state], [cookie, null]]) assert.equal(finishGoogle(c, st), null);
});
