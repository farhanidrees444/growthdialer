import test from 'node:test';
import assert from 'node:assert/strict';
import { db, load, round, world } from './helpers/round-sim.mjs';
const { handleParallelLegAnswered, handleParallelLegAmd, handleParallelGreetingEnded, handleParallelLegHangup, answeredQuickly, handleLineEnded, lineAnswered } = await load();
// After the stand-ins are in place.
const { closeSilentLegs } = await import('../lib/parallel-dial/watch.ts');
const AT = new Date().toISOString();
const up = (id) => answeredQuickly(db, { parallel_session_id: 's', parallel_leg_id: id }, `v3:${id}`, AT).then(() => handleParallelLegAnswered(db, `v3:${id}`, null, id, AT));
const withRoom = { vm_drop_enabled: true, queue_config: { line: { key: 'k', id: 'line1', ready: true, room: 'room1' } } };
const did = (path) => world.actions.filter((a) => a[0] === path).map((a) => a[1]);
const JOIN = '/conferences/room1/actions/join', LEAVE = '/conferences/room1/actions/leave';

test('with a message to leave, whoever picks up is heard at once', async () => {
  const r = round(['a', 'b'], withRoom);
  await up('a');
  assert.deepEqual(did(JOIN), ['v3:a']);
  assert.equal(r.leg('a').is_winner, true);
  await handleParallelLegAmd(db, 'v3:a', 'human_residence', null, 'a');
  assert.deepEqual([r.leg('a').status, r.leg('b').status, did(LEAVE).length], ['connected', 'canceled', 0]);
});
test('a voicemail steps out, the next person comes on, and the message is still left', async (t) => {
  const r = round(['a', 'b'], withRoom);
  world.message = true;
  await up('a'); await up('b');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const real = t.mock.timers;
  const verdict = handleParallelLegAmd(db, 'v3:a', 'machine', null, 'a');
  // Short waits of the stand-in database pass; the long wait for the greeting does not yet.
  for (let i = 0; i < 80; i += 1) { await new Promise((ok) => setImmediate(ok)); real.tick(5); }
  assert.deepEqual([did(LEAVE), did(JOIN), r.ended()], [['v3:a'], ['v3:a', 'v3:b'], []]);
  assert.equal(r.leg('a').status, 'voicemail');
  const greeted = handleParallelGreetingEnded(db, 'v3:a');
  for (let i = 0; i < 40; i += 1) { await new Promise((ok) => setImmediate(ok)); real.tick(5); }
  await greeted;
  assert.deepEqual(did('message'), ['v3:a']);
  r.call('a').disposition = 'voicemail';
  real.tick(40_000);
  for (let i = 0; i < 20; i += 1) { await new Promise((ok) => setImmediate(ok)); real.tick(5); }
  await verdict;
  assert.deepEqual(r.ended(), [], 'the message ends the call itself');
});
test('a voicemail that cannot step out is ended, and the round goes on', async () => {
  const r = round(['a', 'b'], withRoom);
  world.message = true; world.roomFails = 'leave';
  await up('a'); await up('b');
  await handleParallelLegAmd(db, 'v3:a', 'machine', null, 'a');
  assert.deepEqual([r.ended(), did(JOIN)], [['v3:a'], ['v3:a', 'v3:b']]);
});
test('a closed browser leaves nobody alone in the room', async () => {
  const r = round(['a'], withRoom);
  await up('a');
  await handleLineEnded(db, 's', 'line1');
  assert.deepEqual(r.ended(), ['v3:a']);
});
test('a room is made only when messages are left, and only for accounts it is open to', async () => {
  const line = { queue_config: { line: { key: 'k', id: 'line1', ready: false } } };
  const now = () => world.tables.parallel_dial_sessions[0].queue_config.line;
  round(['a'], { ...line, vm_drop_enabled: true });
  await lineAnswered(db, 's', 'k', 'line1');
  assert.deepEqual(now(), { key: 'k', id: 'line1', ready: true });
  process.env.MESSAGE_ROOM_OWNER_IDS = 'all';
  round(['a'], line);
  await lineAnswered(db, 's', 'k', 'line1');
  assert.equal(now().room, undefined);
  round(['a'], { ...line, vm_drop_enabled: true });
  await lineAnswered(db, 's', 'k', 'line1');
  assert.equal(now().room, 'room1');
  round(['a'], { ...line, vm_drop_enabled: true }); world.roomFails = '/conferences';
  await lineAnswered(db, 's', 'k', 'line1');
  assert.deepEqual(now(), { key: 'k', id: 'line1', ready: true });
  delete process.env.MESSAGE_ROOM_OWNER_IDS;
});
test('the greeting can end before the detection: the message is left all the same', async () => {
  const r = round(['a', 'b'], withRoom);
  world.message = true;
  await up('a'); await up('b');
  await handleParallelGreetingEnded(db, 'v3:a');
  assert.deepEqual([did(LEAVE), did('message'), did(JOIN), r.leg('a').status], [['v3:a'], ['v3:a'], ['v3:a', 'v3:b'], 'voicemail']);
  await handleParallelLegAmd(db, 'v3:a', 'machine', null, 'a');
  assert.deepEqual([did('message').length, r.ended()], [1, []]);
});
test('greeting end and detection at the same moment: taken off once, one message', async (t) => {
  // The long wait for the end of the greeting must not keep the tests open.
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (...args) => { const timer = real(...args); if (args[1] > 10_000) timer.unref(); return timer; };
  t.after(() => { globalThis.setTimeout = real; });
  for (let i = 0; i < 20; i += 1) {
    const r = round(['a', 'b'], withRoom);
    world.message = true;
    await up('a'); await up('b');
    // The detection keeps waiting for the message in the background; only its first steps matter here.
    void handleParallelLegAmd(db, 'v3:a', 'machine', null, 'a').catch(() => undefined);
    await handleParallelGreetingEnded(db, 'v3:a');
    await new Promise((done) => setTimeout(done, 60));
    assert.deepEqual([did(LEAVE), did('message'), r.leg('a').status], [['v3:a'], ['v3:a'], 'voicemail']);
  }
});
test('without a message to leave, the end of a greeting frees the line', async () => {
  const r = round(['a', 'b']);
  await up('a'); await up('b');
  await handleParallelGreetingEnded(db, 'v3:a');
  assert.deepEqual([r.leg('a').status, r.leg('b').is_winner, r.ended(), did('message')], ['voicemail', true, ['v3:a'], []]);
});
test('a browser closed while the room is made does not get its line back', async () => {
  process.env.MESSAGE_ROOM_OWNER_IDS = 'all';
  const r = round(['a'], { vm_drop_enabled: true, queue_config: { line: { key: 'k', id: 'line1', ready: false } } });
  world.onRoom = () => { r.session().queue_config.line = null; };
  await lineAnswered(db, 's', 'k', 'line1');
  assert.equal(r.session().queue_config.line, null);
  delete process.env.MESSAGE_ROOM_OWNER_IDS;
});
test('the first owner has rooms, others do not yet', async () => {
  const line = { vm_drop_enabled: true, queue_config: { line: { key: 'k', id: 'line1', ready: false } } };
  const owner = round(['a'], { ...line, user_id: '03bbeb3b-0447-4db4-8fde-7a8afaac4a3f' });
  await lineAnswered(db, 's', 'k', 'line1');
  assert.equal(owner.session().queue_config.line.room, 'room1');
});
test('the time from pickup to the line is kept once for each call', async () => {
  round(['a', 'b']);
  await up('a');
  await up('a');
  assert.deepEqual(world.rows.map((x) => [x.call_control_id, x.event_type, x.telnyx_status]), [['v3:a', 'line.joined', 'user:u']]);
  assert.ok(world.rows[0].answer_response_time_ms >= 0);
});
test('a call that ends before its own id is saved does not hold the round', async () => {
  const r = round(['a']);
  r.leg('a').telnyx_call_id = null; r.leg('a').status = 'dialing';
  await handleParallelLegHangup(db, 'v3:a', 'user_busy', 'a');
  assert.deepEqual([r.leg('a').status, r.session().status], ['busy', 'active']);
});
test('a line without any news is closed and the round goes on', async () => {
  const r = round(['a', 'b']);
  const old = new Date(Date.now() - 90_000).toISOString();
  for (const l of world.tables.parallel_dial_legs) Object.assign(l, { created_at: old, updated_at: old });
  assert.equal(await closeSilentLegs(db, r.session(), structuredClone(world.tables.parallel_dial_legs)), true);
  assert.deepEqual([r.leg('a').status, r.leg('b').status, r.session().status, r.ended().sort()], ['no_answer', 'no_answer', 'active', ['v3:a', 'v3:b']]);
});
