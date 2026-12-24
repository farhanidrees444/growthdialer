import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const drop = read('lib/voicemail/drop-on-call.ts'), amd = read('lib/parallel-dial/handle-amd.ts'), hook = read('lib/telephony/telnyx/voice-webhook-processor.ts');

test('nothing about a message is sent without waiting for it', () => {
  assert.doesNotMatch(drop, /void supabase/);
  assert.doesNotMatch(amd, /void (play|drop)/);
});
test('the message waits for the end of the greeting', () => {
  assert.match(hook, /call\.machine\.premium\.greeting\.ended[\s\S]{0,400}handleParallelGreetingEnded/);
  const detected = amd.slice(amd.indexOf('export async function handleParallelLegAmd'), amd.indexOf('export async function handleParallelGreetingEnded'));
  assert.doesNotMatch(detected, /playMessage/);
});
test('a line with a person on it never gets the message, and every line is ended', () => {
  const ended = amd.slice(amd.indexOf('export async function handleParallelGreetingEnded'));
  assert.match(ended, /leg\.is_winner/);
  assert.match(drop, /await hangupCallControl/);
});
test('several lines leave the message only when the user turned it on', () => {
  assert.match(read('app/(v2)/v2/dialer/page.tsx'), /vm_drop_enabled: leaveSelf === 'on'/);
  assert.match(read('app/(v2)/v2/dialer/page.tsx'), /'gd_v2_leave_message', 'off'/);
  assert.match(read('app/api/dialer/parallel-session/start/route.ts'), /vm_drop_enabled \?\? false/);
});
