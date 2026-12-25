import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { isOnlyThem } from '../lib/v2/skip-reason.ts';

const root = new URL('..', import.meta.url).href;
const stubs = {
  '@/lib/supabase/service': 'export const createServiceClient = () => null;',
  '@/lib/v2/team-server': 'export const doNotCallOwners = async () => globalThis.__owners();',
};
register('data:text/javascript,' + encodeURIComponent(`
const stubs = ${JSON.stringify(stubs)};
export async function resolve(spec, ctx, next) {
  if (stubs[spec]) return { url: 'data:text/javascript,' + encodeURIComponent(stubs[spec]), shortCircuit: true };
  if (spec.startsWith('@/')) return next(${JSON.stringify(root)} + spec.slice(2) + '.ts', ctx);
  if (spec.startsWith('.') && !/\\.\\w+$/.test(spec)) return next(spec + '.ts', ctx);
  return next(spec, ctx);
}`), import.meta.url);
const { checkDialAllowed } = await import('../lib/compliance/dial-guard.ts');

const DOWN = { data: null, error: { message: 'down' } };
/** A database that gives these answers, one for each question. */
function dbWith(answers) {
  let asked = 0;
  const query = new Proxy({}, { get: (_t, key) => (key === 'then' ? (ok) => ok(answers[Math.min(asked++, answers.length - 1)]) : () => query) });
  return { from: () => query, asked: () => asked };
}
const call = (db, more = {}) => checkDialAllowed(db, { userId: 'u', phone: '+12125551234', lead: {}, now: new Date('2026-07-15T16:00:00Z'), ...more });
globalThis.__owners = () => ['u'];

test('a list that cannot be read blocks the call', async () => {
  const no = await call(dbWith([DOWN]));
  assert.deepEqual([no.allowed, no.reason], [false, 'unchecked']);
  // It is not about this one person, so a list stops instead of going past them.
  assert.equal(isOnlyThem(no.reason), false);
});
test('a short hiccup does not stop a call, and does not hide the list', async () => {
  assert.equal((await call(dbWith([DOWN, { data: [], error: null }]))).allowed, true);
  assert.equal((await call(dbWith([DOWN, { data: [{ id: 'x' }], error: null }]))).reason, 'dnc');
});
test('the lead itself that cannot be read blocks too', async () => {
  assert.equal((await call(dbWith([DOWN]), { lead: undefined, leadId: 'l' })).reason, 'unchecked');
});
test('a team that cannot be read blocks: a colleague may have the number on the list', async (t) => {
  globalThis.__owners = () => { throw new Error('down'); };
  t.after(() => { globalThis.__owners = () => ['u']; });
  assert.equal((await call(dbWith([{ data: [], error: null }]))).reason, 'unchecked');
});
test('a list that can be read works as before', async () => {
  assert.equal((await call(dbWith([{ data: [], error: null }]))).allowed, true);
  assert.equal((await call(dbWith([{ data: [{ id: 'x' }], error: null }]))).reason, 'dnc');
});
