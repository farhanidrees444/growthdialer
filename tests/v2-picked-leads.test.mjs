import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const query = readFileSync(new URL('../lib/dialer/queue-query.ts', import.meta.url), 'utf8');
const start = readFileSync(new URL('../app/api/dialer/parallel-session/start/route.ts', import.meta.url), 'utf8');

test('calling picked leads on several lines never falls back to the whole queue', () => {
  assert.equal(query.match(/if \(onlyIds\) query = query\.in\('id', onlyIds\);/g)?.length, 2);
  assert.match(query, /onlyIds: config\.onlyIds/);
  assert.match(start, /onlyIds !== undefined && !\(Array\.isArray\(onlyIds\) && onlyIds\.length > 0/);
});
