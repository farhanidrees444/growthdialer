import test from 'node:test';
import assert from 'node:assert/strict';
import { addWords, insideVoice, readWords } from '../lib/v2/live-words.ts';

const ev = (transcript, transcription_track, is_final = true) => ({ transcription_data: { transcript, transcription_track, is_final } });

test('each side of the line gets the right person', () => {
  assert.equal(insideVoice({ direction: 'outbound', telnyx_webrtc_leg_id: 'abc-local' }), 'you');
  assert.equal(insideVoice({ direction: 'outbound', telnyx_webrtc_leg_id: null }), 'you');
  assert.equal(insideVoice({ direction: 'outbound', telnyx_webrtc_leg_id: 'v3:joined' }), 'them');
  assert.equal(insideVoice({ direction: 'inbound', telnyx_webrtc_leg_id: null }), 'them');
  assert.deepEqual(readWords(ev('Hello?', 'outbound'), 'you', 5), { who: 'them', text: 'Hello?', at: 5 });
  assert.equal(readWords(ev('Hi', 'inbound'), 'you', 5).who, 'you');
  assert.equal(readWords(ev('Hi'), 'you', 5).who, null);
});

test('unfinished words, silence and our own notice are not shown', () => {
  assert.equal(readWords(ev('Hel', 'inbound', false), 'you', 1), null);
  assert.equal(readWords(ev('  ', 'inbound'), 'you', 1), null);
  assert.equal(readWords(ev('This call may be recorded for quality purposes.', 'inbound'), 'you', 1), null);
  assert.equal(readWords(null, 'you', 1), null);
});

test('a person who keeps talking stays on one line', () => {
  let l = addWords([], { who: 'them', text: 'Hello.', at: 0 });
  l = addWords(l, { who: 'them', text: 'This is Jen.', at: 1500 });
  l = addWords(l, { who: 'you', text: 'Hi Jen.', at: 2500 });
  l = addWords(l, { who: 'you', text: 'Got a minute?', at: 9000 });
  assert.deepEqual(l.map((w) => w.text), ['Hello. This is Jen.', 'Hi Jen.', 'Got a minute?']);
});
