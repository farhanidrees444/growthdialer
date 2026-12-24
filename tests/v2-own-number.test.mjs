import test from 'node:test';
import assert from 'node:assert/strict';
import { codeFrom, ownNumberFrom, verifiedOwnNumber } from '../lib/v2/own-number.ts';
import { setupSteps } from '../lib/v2/home-view.ts';

test('a real number is read, anything else is refused', () => {
  assert.equal(ownNumberFrom('(551) 284-6241'), '+15512846241');
  assert.equal(ownNumberFrom('+92 300 1234567'), '+923001234567');
  for (const bad of ['911', '+1555', '', null, 42, '+88213123456', 'x'.repeat(50)]) assert.equal(ownNumberFrom(bad), null, String(bad));
});
test('a code is letters and digits only', () => {
  assert.equal(codeFrom(' 123 456 '), '123456');
  for (const bad of ['', '12', '12/../34', null]) assert.equal(codeFrom(bad), null);
});
test('only a confirmed number of the same person is used', async () => {
  const seen = [];
  const db = (row, error = null) => { const q = { select: () => q, eq: (k, v) => { seen.push([k, v]); return q; }, maybeSingle: async () => ({ data: row, error }) }; return { from: () => q }; };
  assert.equal(await verifiedOwnNumber(db({ phone_number: '+15512846241' }), 'u1'), '+15512846241');
  assert.deepEqual(seen, [['user_id', 'u1'], ['status', 'verified']]);
  assert.equal(await verifiedOwnNumber(db(null, { message: 'no table' }), 'u1'), null);
});
test('the trial asks to connect a number, a plan asks to get one', () => {
  const s = { hasNumber: false, hasLeads: false, hasCalled: false };
  assert.match(setupSteps({ ...s, ownNumber: true }).next.title, /Connect/);
  assert.match(setupSteps(s).next.title, /Get a phone number/);
});
