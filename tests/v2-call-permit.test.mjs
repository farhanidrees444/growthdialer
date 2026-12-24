import test from 'node:test';
import assert from 'node:assert/strict';
import { placedByBrowser, readPermit, writePermit } from '../lib/v2/call-permit.ts';

const A = '+15035550101', B = '+15125550102', user = '03bbeb3b-0447-4db4-8fde-7a8afaac4a3f';
/** The table, with only what this code asks of it. */
function table(broken = false) {
  const rows = [], bad = { message: 'down' };
  return { rows, from: () => {
    let list = [...rows];
    const q = {
      upsert: async (r) => { if (broken) return { error: bad }; rows.push(r); return { error: null }; },
      select: () => q, order: () => { list.sort((a, b) => (a.window_start < b.window_start ? 1 : -1)); return q; }, limit: () => q,
      like: (k, v) => { list = list.filter((r) => r[k].startsWith(v.slice(0, -1))); return q; },
      gte: (k, v) => { list = list.filter((r) => r[k] >= v); return q; },
      maybeSingle: async () => (broken ? { data: null, error: bad } : { data: list[0] ?? null, error: null }),
    };
    return q;
  } };
}

test('an allowed call names the person who asked', async () => {
  const db = table();
  assert.equal(await writePermit(db, { userId: user, from: A, to: B }), true);
  assert.deepEqual(await readPermit(db, A, B), { userId: user, unknown: false });
});
test('another number, another person called, or an old permit does not count', async () => {
  const db = table(), now = Date.now();
  await writePermit(db, { userId: user, from: A, to: B }, now);
  assert.equal((await readPermit(db, '+15035550999', B, now)).userId, null);
  assert.equal((await readPermit(db, A, '+15125550999', now)).userId, null);
  assert.equal((await readPermit(db, A, B, now + 6 * 60_000)).userId, null);
  assert.deepEqual(await readPermit(db, 'anonymous', B, now), { userId: null, unknown: false });
});
test('when the table cannot be read, a real call is not cut', async () => {
  assert.equal((await readPermit(table(true), A, B)).unknown, true);
  assert.equal(await writePermit(table(true), { userId: user, from: A, to: B }), false);
});
test('only calls placed by a browser are checked', () => {
  const web = { direction: 'outgoing', connection_id: 'browser', client_state: null };
  assert.equal(placedByBrowser(web, 'app'), true);
  assert.equal(placedByBrowser({ ...web, connection_id: 'app' }, 'app'), false);
  assert.equal(placedByBrowser({ ...web, client_state: 'abc' }, 'app'), false);
  assert.equal(placedByBrowser({ ...web, direction: 'incoming' }, 'app'), false);
  assert.equal(placedByBrowser(web, null), false);
});
