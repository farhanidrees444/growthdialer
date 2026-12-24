import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { pageNow } from '../lib/v2/old-pages.ts';

test('every page of the old app opens its new page, except the printed receipt', () => {
  const pages = readdirSync('app/(dashboard)', { recursive: true }).map(String).filter((f) => f.endsWith('page.tsx')).map((f) => `/${f.replace(/\/page\.tsx$/, '').replaceAll('[id]', 'x')}`);
  assert.ok(pages.length > 20);
  const left = pages.filter((p) => pageNow(p) === null);
  assert.deepEqual(left.sort(), ['/billing/receipt/x', '/pricing/success']);
});

test('every new address is a real page', () => {
  for (const old of ['/dashboard', '/dashboard/integrations', '/dialer', '/incoming', '/leads', '/sequences', '/calls', '/recordings', '/coaching/live', '/analytics', '/leaderboard', '/team', '/numbers', '/settings', '/billing', '/workspace/setup']) {
    const now = pageNow(old);
    assert.ok(now && existsSync(`app/(v2)${now}/page.tsx`), `${old} → ${now}`);
  }
});

test('a recording opens on its own call, and nothing else is taken along', () => {
  const id = '35c08fcd-c481-4d47-8a1d-6033a0e35c29';
  assert.equal(pageNow(`/recordings/${id}`), `/v2/calls?call=${id}`);
  assert.equal(pageNow('/recordings/..%2f..%2fx'), '/v2/calls');
});

test('the website and the new app are left alone', () => {
  for (const p of ['/', '/v2', '/v2/dialer', '/pricing', '/integrations', '/features/salesfloor', '/login', '/leadsource', '/teams', '/join/abc', '/checkout', '/settingsx']) assert.equal(pageNow(p), null, p);
});
