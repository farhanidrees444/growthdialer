import test from 'node:test';
import assert from 'node:assert/strict';
import { database, deskFor, receptionistAccess } from './helpers/receptionist-plan.mjs';

const later = new Date(Date.now() + 20 * 86_400_000).toISOString(), today = new Date().toISOString();
const paid = (user_id, plan, more = {}) => ({ user_id, plan, status: 'active', current_period_end: later, billing_provider: 'whop', whop_sandbox: false, updated_at: today, ...more });
const on = (user_id) => ({ user_id, receptionist_enabled: true, receptionist_business: 'Northwind', receptionist_notes: '' });
const talk = (user_id, seconds) => ({ user_id, transcript: 'Receptionist: Hello', duration_seconds: seconds, created_at: today });

test('any paying Growth or Pro account has the receptionist, Starter and the trial do not', async () => {
  const db = database({ subscriptions: [paid('g', 'growth'), paid('p', 'pro'), paid('s', 'starter'), paid('old', 'pro', { status: 'canceled' })] });
  assert.deepEqual(await receptionistAccess(db, 'g'), { access: 'open', minutes: 60 });
  assert.deepEqual(await receptionistAccess(db, 'p'), { access: 'open', minutes: 200 });
  assert.equal((await receptionistAccess(db, 's')).access, 'locked');
  assert.equal((await receptionistAccess(db, 'nobody')).access, 'locked');
  assert.equal((await receptionistAccess(db, 'old')).access, 'locked');
});

test('someone in a team has what the owner pays for, with minutes of their own', async () => {
  const db = database({ subscriptions: [paid('boss', 'growth')], team_people: [{ user_id: 'rep', owner_id: 'boss', role: 'rep', status: 'active' }], user_settings: [on('rep'), on('boss')], calls: [talk('boss', 3600)] });
  assert.equal((await receptionistAccess(db, 'rep')).access, 'open');
  assert.equal((await deskFor(db, 'rep'))?.business, 'Northwind');
  assert.equal(await deskFor(db, 'boss'), null);
});

test('when the minutes of the month are used, the caller gets voicemail', async () => {
  const tables = { subscriptions: [paid('g', 'growth')], user_settings: [on('g')], calls: [talk('g', 1800), { user_id: 'g', transcript: 'You: hi', duration_seconds: 9000, created_at: today }] };
  assert.equal((await deskFor(database(tables), 'g'))?.business, 'Northwind');
  tables.calls.push(talk('g', 1790));
  assert.equal(await deskFor(database(tables), 'g'), null);
});
