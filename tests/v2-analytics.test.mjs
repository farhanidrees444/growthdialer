import test from 'node:test';
import assert from 'node:assert/strict';
const g = await import('../lib/analytics/google.ts');

const setUp = (id, host = 'app.growthdialer.com') => {
  process.env.NEXT_PUBLIC_GA_ID = id;
  const added = [];
  globalThis.window = { location: { hostname: host, href: 'https://app.growthdialer.com/v2/leads?q=%2B15551234567&utm_source=g2', origin: 'https://app.growthdialer.com' } };
  globalThis.document = { referrer: '', head: { appendChild: (s) => added.push(s.src) }, createElement: () => ({}) };
  return added;
};
const sent = () => window.dataLayer.map((a) => [...a]);

test('nothing loads with a wrong id, or on a test copy', () => {
  for (const host of ['localhost', 'growthdialer.com.evil.com', 'growthdialer-git-x.vercel.app']) { assert.deepEqual(setUp('', host), []); assert.equal(g.initGoogle(), false); }
  for (const id of ['UA-1234-1', 'G-<script>']) { assert.deepEqual(setUp(id), []); assert.equal(g.initGoogle(), false); assert.equal(window.dataLayer, undefined); }
});
test('pages go out without the search, and events without phone numbers', () => {
  const added = setUp('');
  assert.equal(g.initGoogle(), true); assert.equal(added.length, 1); assert.match(added[0], /id=G-F3MP7DFMRM$/);
  g.googleEvent('signed_up', { method: 'email', phone: '+15551234567' });
  g.googlePage('/v2/inbox?from=%2B15551234567');
  const all = JSON.stringify(sent());
  assert.doesNotMatch(all, /5551234567/); assert.match(all, /utm_source=g2/);
  assert.ok(sent().some((a) => a[0] === 'event' && a[1] === 'sign_up' && a[2].method === 'email'));
  assert.ok(sent().some((a) => a[1] === 'page_view' && a[2].page_location === 'https://app.growthdialer.com/v2/inbox'));
});
test('declining later stops counting, accepting starts it again', () => {
  g.stopGoogle();
  const before = sent().length;
  g.googlePage('/pricing'); g.googleEvent('signed_up', {});
  assert.equal(sent().length, before);
  assert.deepEqual(sent().at(-1), ['consent', 'update', { analytics_storage: 'denied' }]);
  assert.equal(g.initGoogle(), true); assert.ok(sent().some((a) => a[1] === 'update' && a[2].analytics_storage === 'granted'));
});
test('no ads anywhere', () => {
  const rules = sent().filter((a) => a[0] === 'consent' && a[1] === 'default').map((a) => a[2]);
  assert.ok(rules.length > 0);
  const updates = sent().filter((a) => a[0] === 'consent' && a[1] === 'update').map((a) => a[2]);
  assert.ok(updates.length > 0);
  for (const u of updates) for (const k of ['ad_storage', 'ad_user_data', 'ad_personalization']) assert.notEqual(u[k], 'granted');
  for (const r of rules) assert.deepEqual([r.ad_storage, r.ad_user_data, r.ad_personalization], ['denied', 'denied', 'denied']);
});
