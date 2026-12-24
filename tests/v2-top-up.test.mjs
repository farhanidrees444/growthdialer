import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === './whop' ? { url: 'data:text/javascript,export const whopReady = () => true;', shortCircuit: true } : n(s, c); }`), import.meta.url);
const { readTopUp } = await import('../lib/billing/top-up.ts');

const owner = '03bbeb3b-0447-4db4-8fde-7a8afaac4a3f';
const pay = (more = {}) => ({ id: 'pay_1', account_id: 'biz_1', product_id: 'prod_credit', status: 'paid', refunded_at: null,
  metadata: { growthdialer_top_up: owner, growthdialer_amount: '25' }, subtotal: { amount: '25.00', currency: 'usd', decimals: 2 }, ...more });
const read = (p) => readTopUp(p, 'biz_1', 'prod_credit');

test('a paid top-up at the asked price adds exactly that amount', () => {
  assert.deepEqual(read(pay()), { ownerId: owner, amount: 25, paymentId: 'pay_1' });
  assert.equal(read(pay({ subtotal: { amount: '2500', currency: 'usd', decimals: 2 } }))?.amount, 25);
});

test('anything else adds nothing', () => {
  for (const wrong of [
    { status: 'pending' }, { status: 'open' }, { refunded_at: '2026-12-24T00:00:00Z' },
    { product_id: 'prod_starter' }, { account_id: 'biz_other' },
    { subtotal: { amount: '0.00', currency: 'usd', decimals: 2 } }, { subtotal: { amount: '12.50', currency: 'usd', decimals: 2 } },
    { subtotal: { amount: '25.00', currency: 'eur', decimals: 2 } }, { subtotal: null, total: null },
    { metadata: { growthdialer_top_up: owner, growthdialer_amount: '1000' } }, { metadata: { growthdialer_top_up: 'me', growthdialer_amount: '25' } },
    { metadata: { growthdialer_intent: owner } }, { metadata: null },
  ]) assert.equal(read(pay(wrong)), null, JSON.stringify(wrong));
  assert.equal(readTopUp(pay(), 'biz_1', null), null);
  assert.equal(readTopUp(pay(), undefined, 'prod_credit'), null);
});
