import test from 'node:test';
import assert from 'node:assert/strict';
import { db, load, round, world } from './helpers/round-sim.mjs';
const { handleParallelLegHangup, putOnLine } = await load();
const { dialParallelBatch, LinesFullError, UncheckedError } = await import(new URL('../lib/parallel-dial/dial-batch.ts', import.meta.url).href);
const { TelephonyHttpError } = await import('@/lib/telephony/telnyx/http');

/** A session that is about to place its first round. */
function start(leads, place) {
  const r = round([], { status: 'active', lines_count: leads.length, total_batches: 0, total_dialed: 0 });
  r.session().queue_config.onlyIds = leads;
  world.leads = leads.map((id, i) => ({ id, name: id, phone: `+1415555010${i}` }));
  world.place = async (p) => {
    const done = await place(p);
    world.tables.calls.push({ id: `call-${p.leadId}`, telnyx_call_id: `v3:${p.leadId}`, answered_at: null });
    return done ?? { callControlId: `v3:${p.leadId}`, dbCallId: `call-${p.leadId}` };
  };
  return { ...r, go: () => dialParallelBatch(db, structuredClone(r.session()), 'u'), of: (id) => world.tables.parallel_dial_legs.find((l) => l.lead_id === id) };
}

test('every line rings, and the calls are counted', async () => {
  const r = start(['a', 'b', 'c'], async () => {});
  const { legs } = await r.go();
  assert.deepEqual(legs.map((l) => l.status), ['ringing', 'ringing', 'ringing']);
  assert.deepEqual([r.session().status, r.session().total_dialed, r.session().total_batches], ['dialing', 3, 1]);
});
test('someone who picks up before the call is written down stays on the line', async () => {
  const r = start(['a', 'b'], async (p) => { if (p.leadId === 'a') assert.equal(await putOnLine(db, 's', p.parallelLegId, 'v3:a'), true); });
  await r.go();
  assert.deepEqual([r.of('a').status, r.of('a').is_winner, r.of('a').telnyx_call_id, r.session().status], ['answered', true, 'v3:a', 'connected']);
});
test('a call that was on its way out when the round stopped does not ring', async () => {
  const r = start(['a'], async (p) => { world.tables.parallel_dial_legs.find((l) => l.id === p.parallelLegId).status = 'canceled'; r.session().status = 'paused'; });
  await r.go();
  assert.deepEqual([r.of('a').status, r.ended()[0], world.tables.calls.length], ['canceled', 'v3:a', 0]);
  assert.equal(r.session().status, 'paused');
});
test('a session that was stopped places no calls', async () => {
  const r = start(['a'], async () => { throw new Error('must not be called'); });
  const stale = structuredClone(r.session());
  r.session().status = 'ended';
  assert.deepEqual(await dialParallelBatch(db, stale, 'u'), { legs: [], leads: [] });
  assert.equal(r.session().status, 'ended');
});
test('when all lines are busy nobody is used up', async () => {
  const r = start(['a', 'b'], async () => { throw new TelephonyHttpError(403, 'User channel limit exceeded D1'); });
  await assert.rejects(r.go(), LinesFullError);
  assert.deepEqual([world.tables.parallel_dial_legs.length, r.session().status, r.session().total_dialed, r.session().total_batches], [0, 'active', 0, 0]);
});
test('when only some fit, the round goes on with those', async () => {
  const r = start(['a', 'b'], async (p) => { if (p.leadId === 'b') throw new TelephonyHttpError(403, 'User channel limit exceeded D1'); });
  const { legs, full } = await r.go();
  assert.deepEqual([full, r.session().total_dialed, r.session().status, legs.map((l) => [l.status, l.telnyx_call_id])], [true, 1, 'dialing', [['ringing', 'v3:a'], ['failed', null]]]);
});
test('a round whose only call ended while it was being written down is over', async () => {
  const r = start(['a'], async (p) => { await handleParallelLegHangup(db, 'v3:a', 'user_busy', p.parallelLegId); });
  await r.go();
  assert.deepEqual([r.of('a').status, r.session().status], ['busy', 'active']);
});
test('too many requests in one second is tried again, not taken for full lines', async () => {
  let asked = 0;
  const r = start(['a'], async () => { asked += 1; if (asked === 1) throw new TelephonyHttpError(429, '90103'); });
  const { legs, full } = await r.go();
  assert.deepEqual([asked, full, legs[0].status], [2, false, 'ringing']);
});
test('when the do not call list cannot be read, the round waits instead of being over', async () => {
  const r = start(['a', 'b'], async () => { throw new Error('must not be called'); });
  world.unchecked = ['a', 'b'];
  await assert.rejects(r.go(), UncheckedError);
  assert.deepEqual([world.tables.parallel_dial_legs.length, r.session().status], [0, 'active']);
});
test('only the people who could be checked are called', async () => {
  const r = start(['a', 'b'], async () => {});
  world.unchecked = ['a'];
  assert.deepEqual((await r.go()).legs.map((l) => l.lead_id), ['b']);
});
