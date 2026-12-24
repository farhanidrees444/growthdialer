import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { pollWhileVisible } = await import('../lib/v2/poll.ts');

function page(t) {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  const heard = new Set();
  globalThis.document = { visibilityState: 'visible', addEventListener: (_, f) => heard.add(f), removeEventListener: (_, f) => heard.delete(f) };
  return { heard, show: (v) => { document.visibilityState = v ? 'visible' : 'hidden'; for (const f of heard) f(); } };
}

test('asks on time in view, not at all in the background, and once on coming back', (t) => {
  const p = page(t); let n = 0;
  const stop = pollWhileVisible(() => { n += 1; }, 1000);
  t.mock.timers.tick(3000); assert.equal(n, 3);
  p.show(false); t.mock.timers.tick(60_000); assert.equal(n, 3);
  t.mock.timers.tick(900); p.show(true); assert.equal(n, 4);
  t.mock.timers.tick(900); assert.equal(n, 4); t.mock.timers.tick(100); assert.equal(n, 5);
  stop(); t.mock.timers.tick(5000); assert.equal(n, 5); assert.equal(p.heard.size, 0);
});
test('a quick look away and back asks for nothing extra', (t) => {
  const p = page(t); let n = 0;
  const stop = pollWhileVisible(() => { n += 1; }, 1000);
  t.mock.timers.tick(200); p.show(false); t.mock.timers.tick(300); p.show(true); assert.equal(n, 0);
  stop();
});
test('the sign-in check covers pages, not API calls or files', () => {
  const src = readFileSync(new URL('../proxy.ts', import.meta.url), 'utf8');
  const matcher = new RegExp(`^${src.match(/matcher: \['(.+)'\]/)[1].replaceAll('\\\\', '\\')}$`);
  for (const path of ['/', '/v2', '/v2/dialer', '/login', '/billing', '/dashboard', '/apiary']) assert.match(path, matcher);
  for (const path of ['/api/v2/home', '/api/telnyx/webhook', '/_next/static/a.js', '/logo.png', '/sitemap.xml']) assert.doesNotMatch(path, matcher);
});
test('the heartbeat that lets a hidden tab ring is never paused', () => {
  const src = readFileSync(new URL('../components/v2/phone.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /pollWhileVisible/);
  assert.match(src, /setInterval\(\(\) => send\(navigator\.onLine \? current\(\) : 'offline'\), HEARTBEAT_MS\)/);
});
