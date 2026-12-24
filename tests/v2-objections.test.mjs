import test from 'node:test';
import assert from 'node:assert/strict';
import { OBJECTIONS, lastObjection, objectionIn } from '../lib/v2/objections.ts';

test('hears the usual push back', () => {
  const said = {
    not_interested: ['Yeah, I\u2019m not really interested.', 'No thank you.', 'We are not interested at all'],
    busy: ["I'm kind of busy right now", 'This is not a good time', "I'm in a meeting"],
    have_one: ['We already have someone for that', "We're all set", "We're happy with our provider"],
    send_email: ['Can you just send me an email?', 'Could you email me', 'Send over some information'],
    price: ["That's too expensive", "We don't have the budget"],
    later: ['Call me back next month', 'Can you call later?', 'Maybe next quarter'],
    not_me: ["I'm not the right person", "I don't handle that"],
    who: ['Who is this?', 'How did you get my number?', 'Is this a sales call?'],
  };
  for (const [key, lines] of Object.entries(said)) for (const line of lines) assert.equal(objectionIn(line), key, line);
  assert.equal(OBJECTIONS.length, Object.keys(said).length);
});
test('stays quiet in a normal talk', () => {
  for (const line of ['Yes, I am interested.', 'Hello, this is Ann.', 'Sure, tell me more', 'My email is ann at pike dot com', 'We have ten people on the team', 'What does it cost?', 'It was a busy street', 'Next week works for the meeting']) assert.equal(objectionIn(line), null, line);
});
test('only the other person counts, the last push back wins, and the id holds while they talk on', () => {
  assert.equal(lastObjection([{ who: 'you', text: 'If you are not interested, tell me' }]), null);
  const a = lastObjection([{ who: 'them', text: 'We already have one' }, { who: 'you', text: 'ok' }, { who: 'them', text: 'It is too expensive' }]);
  assert.equal(a.key, 'price');
  const b = lastObjection([{ who: 'them', text: 'We already have one' }, { who: 'you', text: 'ok' }, { who: 'them', text: 'It is too expensive for us this year' }]);
  assert.equal(a.id, b.id);
  const them = (text) => ({ who: 'them', text });
  assert.equal(lastObjection([them('Who is this?'), them('Ah, right')])?.key, 'who');
  assert.equal(lastObjection([them('Who is this?'), them('Ah, right'), them('Go on'), them('Yes')]), null);
});
