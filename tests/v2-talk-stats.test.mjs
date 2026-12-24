import test from 'node:test';
import assert from 'node:assert/strict';
import { linesOf, talkStats } from '../lib/v2/talk-stats.ts';
import { adviceFrom, buildInsights } from '../lib/v2/insights.ts';

const talk = (id, text, good = false) => ({ id, who: 'x', text, seconds: 60, good, at: '2026-12-24T10:00:00Z' });

test('notices, the receptionist and lines without a name are not anyone’s words', () => {
  assert.deepEqual(linesOf('Notice: This call may be recorded.\nYou: Hi there\nreally\nMaya: Hello\nReceptionist: Thanks'), [{ you: true, text: 'Hi there' }, { you: false, text: 'Hello' }]);
});
test('who talks, questions and the longest stretch', () => {
  const s = talkStats([talk('a', 'You: one two three\nYou: four five six?\nMaya: seven eight'), talk('b', 'You: one two?\nSam: three four'), talk('c', 'Sam: a b c d\nYou: e f')]);
  assert.deepEqual([s.calls, s.share, s.questions, s.stretch], [3, 56, 0.7, 3]);
  assert.equal(s.goodShare, null);
});
test('a call where only one side spoke is not a talk, and few talks give no average', () => {
  const s = talkStats([talk('a', 'You: hello? hello?'), talk('b', 'You: hi\nMaya: hi')]);
  assert.deepEqual([s.calls, s.share], [1, null]);
});
test('what people say is counted once per call, only from their side', () => {
  const s = talkStats([
    talk('a', 'You: Are you not interested?\nMaya: I’m not interested. No thanks, not interested.'),
    talk('b', 'You: hi\nSam: Just send me an email with the details'),
    talk('c', 'You: hi\nSam: We already work with someone. How much is it?'),
    talk('d', 'You: hi\nSam: please take me off your list'),
  ]);
  assert.deepEqual(Object.fromEntries(s.said.map((x) => [x.key, x.calls])), { interest: 1, email: 1, have: 1, price: 1, stop: 1 });
  assert.equal(s.said.find((x) => x.key === 'email').example.id, 'b');
});

const NOW = new Date('2026-12-24T18:00:00Z');
const toLocal = (iso) => ({ day: iso.slice(0, 10), hour: Number(iso.slice(11, 13)) });
const c = (day, h, more = {}) => ({ direction: 'outgoing', result: 'no_answer', disposition: null, seconds: 0, at: `2026-12-${day}T${h}:00:00Z`, from: '+15035550100', to: '+14155550123', ...more });
test('which call reaches people counts earlier calls too', () => {
  const i = buildInsights([c('24', '17', { result: 'connected', seconds: 95 }), c('23', '17'), c('10', '17')], { days: 7, toLocal, now: NOW });
  assert.deepEqual(i.tries.slice(0, 3), [{ nth: 1, made: 0, pickups: 0 }, { nth: 2, made: 1, pickups: 0 }, { nth: 3, made: 1, pickups: 1 }]);
  assert.equal(i.lengths.find((x) => x.key === 'under120').count, 1);
  assert.equal(i.daily.length, 14);
});
test('missed callers: who was called back, and how soon', () => {
  const missed = (h, from) => c('24', h, { direction: 'incoming', result: 'missed', from, to: '+15035550100' });
  const i = buildInsights([c('24', '16', { to: '+14155550123' }), missed('15', '+14155550123'), missed('14', '+14155550123'), missed('13', '+14155550999'), missed('12', 'anonymous@x')], { days: 7, toLocal, now: NOW });
  assert.deepEqual(i.returned, { missed: 2, back: 1, minutes: 120 });
  assert.equal(adviceFrom({ ...i, returned: { missed: 9, back: 2, minutes: 5 } }).some((a) => a.kind === 'back'), true);
});
