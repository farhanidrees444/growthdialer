import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
test('a listening line is left alone by the call handling, and starts silent', () => {
  const hook = read('app/api/telnyx/webhook/route.ts');
  const skip = hook.indexOf("?.gd_listen) return");
  assert.ok(skip > hook.indexOf('verified.ok') && skip < hook.lastIndexOf('answerMeta ='));
  const route = read('app/api/v2/team/listen/route.ts');
  assert.match(route, /role: 'monitor' \}/);
  assert.match(route, /team\.role === 'rep'/);
  assert.match(read('components/v2/phone.tsx'), /if \(!ear\.mic\) call\.muteAudio\(\)/);
});
