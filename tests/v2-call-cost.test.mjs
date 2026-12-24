import test from 'node:test';
import assert from 'node:assert/strict';
import { readLegCost, withMargin } from '../lib/v2/call-cost.ts';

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

test('the margin is 20% and never rounds below the cost', () => {
  assert.equal(withMargin(1), 1.2);
  assert.equal(withMargin(0.014), 0.02);
  assert.equal(withMargin(0), 0);
});
