import test from 'node:test';
import assert from 'node:assert/strict';
import { readLegCost } from '../lib/v2/call-cost.ts';
import { chargeFor, withMargin } from '../lib/v2/wallet.ts';
import { LIMITS } from '../lib/v2/plan.ts';

test('a cost report is read once per leg, with its parts', () => {
  const leg = readLegCost({ status: 'success', call_leg_id: 'leg1', call_control_id: 'c1', call_session_id: 's1', total_cost: '0.0140', billed_duration_secs: 120,
    cost_parts: [{ call_part: 'sip-trunking', rate: '0.005', cost: '0.010', currency: 'USD', billed_duration_secs: 120 }, { call_part: 'call-control', rate: '0.002', cost: '0.004', currency: 'USD' }] });
  assert.deepEqual({ ref: leg.ref, cost: leg.cost, seconds: leg.seconds, currency: leg.currency, parts: leg.parts.length }, { ref: 'leg1', cost: 0.014, seconds: 120, currency: 'USD', parts: 2 });
});

test('a report without a total uses the sum of its parts; errors and empty reports are skipped', () => {
  assert.equal(readLegCost({ call_control_id: 'c', cost_parts: [{ cost: 0.01 }, { cost: '0.002' }] }).cost, 0.012);
  assert.equal(readLegCost({ status: 'error', call_control_id: 'c', total_cost: 1 }), null);
  assert.equal(readLegCost({ call_control_id: 'c' }), null);
  assert.equal(readLegCost({ total_cost: 1 }), null);
  assert.equal(readLegCost(null), null);
});

test('the margin is 20% on what the call cost us', () => {
  assert.equal(withMargin(1), 1.2);
  assert.equal(withMargin(0.014), 0.0168);
  assert.equal(withMargin(0), 0);
});

test('US and Canada are part of the plan until the month\u2019s minutes are used', () => {
  const leg = { cost: 0.02, includedMinutes: LIMITS.starter.callMinutes };
  assert.equal(chargeFor({ ...leg, country: 'US', usedSeconds: 0 }), 0);
  assert.equal(chargeFor({ ...leg, country: 'CA', usedSeconds: 2000 * 60 - 1 }), 0);
  assert.equal(chargeFor({ ...leg, country: 'US', usedSeconds: 2000 * 60 }), 0.024);
});

test('every other country is paid from the balance, and a guess is never billed', () => {
  assert.equal(chargeFor({ cost: 0.5, country: 'GB', usedSeconds: 0, includedMinutes: 5000 }), 0.6);
  // Jamaica shares +1 with the US but is not part of the plan.
  assert.equal(chargeFor({ cost: 0.5, country: 'JM', usedSeconds: 0, includedMinutes: 5000 }), 0.6);
  assert.equal(chargeFor({ cost: 0.5, country: null, usedSeconds: 0, includedMinutes: 5000 }), 0);
});

test('each plan keeps a margin even when all its minutes are used', () => {
  const perMinute = 0.011, price = { starter: 49, growth: 79, pro: 119 };
  for (const plan of ['starter', 'growth', 'pro']) assert.ok(LIMITS[plan].callMinutes * perMinute < price[plan] * 0.5, plan);
});
