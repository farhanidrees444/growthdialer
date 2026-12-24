import test from 'node:test';
import assert from 'node:assert/strict';
import { db, load, round, world } from './helpers/round-sim.mjs';
const { handleParallelLegAnswered, handleParallelLegAmd, handleParallelLegHangup, answeredQuickly, endOnLine, handleLineEnded, openLine } = await load();
const up = (id) => answeredQuickly(db, { parallel_session_id: 's', parallel_leg_id: id }, `v3:${id}`).then(() => handleParallelLegAnswered(db, `v3:${id}`, null, id));
const verdict = (id, r) => handleParallelLegAmd(db, `v3:${id}`, r, null, id);
const down = (id) => handleParallelLegHangup(db, `v3:${id}`, 'normal_clearing');

test('the first to pick up is on the line at once, and the others stop once it is a person', async () => {
  const r = round(['a', 'b', 'c']);
  await up('a');
  assert.deepEqual(world.actions[0], ['bridge', 'line1', 'v3:a', 'self']);
  assert.deepEqual([r.leg('a').status, r.leg('a').is_winner, r.leg('b').status, r.session().total_connects], ['answered', true, 'ringing', 0]);
  assert.deepEqual([world.news[0].type, world.news[0].leg, world.news[0].call], ['on', 'a', 'call-a']);
  assert.deepEqual(world.recorded, ['call-a']);
  await verdict('a', 'human_residence');
  assert.deepEqual([r.leg('a').status, r.leg('b').status, r.leg('c').status, r.session().total_connects, r.session().status], ['connected', 'canceled', 'canceled', 1, 'connected']);
  await down('a');
  assert.equal(r.session().status, 'active');
  assert.equal(world.news.at(-1).why, 'ended');
  assert.ok(!r.ended().includes('line1'), 'the line stays open');
});
test('a voicemail is taken off, and whoever waits comes next', async () => {
  const r = round(['a', 'b']);
  await up('a'); await up('b');
  assert.deepEqual(r.joins(), ['v3:a']);
  await verdict('a', 'machine');
  assert.deepEqual([r.leg('a').status, r.leg('a').is_winner, r.call('a').disposition], ['voicemail', false, 'got_voicemail']);
  assert.ok(r.ended().includes('v3:a'));
  assert.deepEqual(r.joins(), ['v3:a', 'v3:b']);
  assert.deepEqual(world.news.map((n) => [n.type, n.leg]), [['on', 'a'], ['off', 'a'], ['on', 'b']]);
  await verdict('b', 'human_business');
  assert.deepEqual([r.leg('b').status, r.session().total_connects], ['connected', 1]);
});
test('a person confirmed while a voicemail is heard goes first, and is known to be a person', async () => {
  const r = round(['a', 'b', 'c', 'd']);
  await up('a'); await up('b'); await up('c');
  await verdict('c', 'human_residence');
  assert.equal(r.leg('c').status, 'answered');
  await verdict('a', 'machine');
  assert.deepEqual(r.joins(), ['v3:a', 'v3:c']);
  assert.deepEqual([r.leg('c').status, r.leg('c').hangup_cause, r.leg('b').status, r.leg('d').status], ['connected', null, 'canceled', 'canceled']);
});
test('two at the same moment: one on the line, never two', async () => {
  for (let i = 0; i < 25; i += 1) {
    const r = round(['a', 'b', 'c']);
    await Promise.all([up('a'), up('b'), up('c')]);
    assert.equal(r.joins().length, 1);
    assert.equal(world.tables.parallel_dial_legs.filter((l) => l.is_winner).length, 1);
    assert.ok(world.tables.parallel_dial_legs.filter((l) => !l.is_winner).every((l) => l.status === 'answered'));
    assert.equal(r.session().status, 'connected');
  }
});
test('with a person on the line, a second person is not left waiting', async () => {
  const r = round(['a', 'b']);
  await up('a');
  r.leg('b').status = 'ringing';
  await verdict('a', 'human_residence');
  r.leg('b').status = 'ringing';
  await up('b');
  assert.equal(r.leg('b').status, 'canceled');
  assert.ok(r.ended().includes('v3:b'));
  assert.deepEqual(r.joins(), ['v3:a']);
});
test('when all are voicemails the round is over', async () => {
  const r = round(['a', 'b']);
  await up('a'); await verdict('a', 'machine');
  assert.equal(r.session().status, 'dialing');
  await up('b'); await verdict('b', 'machine');
  assert.equal(r.session().status, 'active');
  assert.equal(r.session().total_connects, 0);
});
test('someone who leaves before it is clear who it was does not stop the round', async () => {
  const r = round(['a', 'b']);
  await up('a'); await down('a');
  assert.equal(world.news.at(-1).why, 'gone');
  assert.deepEqual([r.leg('a').is_winner, r.session().status], [false, 'dialing']);
  await up('b');
  assert.deepEqual(r.joins(), ['v3:a', 'v3:b']);
});
test('ending the call yourself keeps the line, and the result can be asked', async () => {
  const r = round(['a', 'b']);
  await up('a');
  assert.equal(await endOnLine(db, r.session(), false), true);
  assert.deepEqual([r.leg('a').status, r.leg('b').status], ['connected', 'canceled']);
  assert.ok(r.ended().includes('v3:a') && !r.ended().includes('line1'));
  await down('a');
  assert.equal(r.session().status, 'active');
  assert.equal(await endOnLine(db, r.session(), false), false, 'nothing left to end');
});
test('passing over a voicemail brings the next one', async () => {
  const r = round(['a', 'b']);
  await up('a'); await up('b');
  await endOnLine(db, r.session(), true);
  assert.equal(r.leg('a').status, 'voicemail');
  assert.deepEqual(r.joins(), ['v3:a', 'v3:b']);
});
test('a message that is being left is not cut off by the detection', async () => {
  const r = round(['a', 'b']);
  await up('a');
  r.call('a').disposition = 'voicemail';
  await verdict('a', 'machine');
  assert.ok(!r.ended().includes('v3:a'));
  assert.equal(r.leg('b').status, 'canceled');
});
test('a line that is still opening is waited for; one that fails lets go of the call', async () => {
  const r = round(['a'], { queue_config: { line: { key: 'k', id: 'line1', ready: false } } });
  setTimeout(() => { r.session().queue_config.line.ready = true; }, 400);
  await up('a');
  assert.deepEqual(r.joins(), ['v3:a']);
  const f = round(['a', 'b']);
  world.joinFails = 2;
  await up('a');
  assert.deepEqual([f.leg('a').status, f.leg('a').is_winner, f.session().status], ['failed', false, 'dialing']);
  assert.ok(f.ended().includes('v3:a'));
});
test('a closed browser stops everything that rings', async () => {
  const r = round(['a', 'b']);
  await handleLineEnded(db, 's', 'line1');
  assert.deepEqual([r.leg('a').status, r.leg('b').status, r.session().status, r.session().queue_config.line], ['canceled', 'canceled', 'active', null]);
  const other = round(['a']);
  await handleLineEnded(db, 's', 'an-older-line');
  assert.equal(other.leg('a').status, 'ringing');
});
test('the line is closed after the last talk of a session that was stopped', async () => {
  const r = round(['a']);
  await up('a'); await verdict('a', 'human_residence');
  r.session().status = 'ended';
  await down('a');
  assert.ok(r.ended().includes('line1'));
});
test('with a message to leave, only people are put through', async () => {
  const r = round(['a', 'b'], { vm_drop_enabled: true });
  await up('a');
  assert.deepEqual(r.joins(), []);
  await verdict('a', 'machine');
  assert.equal(r.leg('a').status, 'voicemail');
  await up('b'); await verdict('b', 'human_residence');
  assert.deepEqual(r.joins(), ['v3:b']);
  assert.equal(r.leg('b').status, 'connected');
});
test('the browser can tell its own line', async () => {
  round(['a'], { queue_config: { tab: 'queue' } });
  const key = '11111111-1111-4111-8111-111111111111';
  assert.equal(await openLine(db, { id: 's', user_id: 'u' }, key, '+15415550100'), true);
  assert.deepEqual(world.actions[0], ['dial', 'sip:gencredX@sip.telnyx.com', [{ name: 'X-GD-Line', value: key }]]);
  assert.deepEqual(world.tables.parallel_dial_sessions[0].queue_config, { tab: 'queue', line: { key, id: 'line1', ready: false } });
  assert.equal(await openLine(db, { id: 's', user_id: 'u' }, 'not a key', '+15415550100'), false);
});
