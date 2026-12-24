import test from 'node:test';
import assert from 'node:assert/strict';
import { machineHeard, machineIn, voicemailTalk } from '../lib/v2/greeting.ts';

test('greetings are heard as voicemail', () => {
  for (const t of [
    'Please leave your message after the tone.',
    "You've reached Rob with Martin's Construction. Can't get to the phone right now. Please leave a message.",
    'We are sorry. There is no one available to take your call. Please leave a message.',
    'Your call has been forwarded to an automatic voice message system.',
    'The mailbox is full and cannot accept any messages at this time.',
    'Hi, this is Jen. Leave me a quick message and I will call you back.',
    'The person you are trying to reach is not available.',
    'Please leave your name and number and we will get back to you.',
    'If you would like to leave a message, wait for the beep. At the tone, start talking.',
  ]) assert.equal(machineIn(t), 'voicemail', t);
});
test('people are not called machines', () => {
  for (const t of [
    'Hello?', 'Hi, this is Rob.', 'He is not available right now.', 'Would you like to leave a message?', 'Do you want to leave a message', 'Can I take a message?',
    'She is on another call, can I take a message.', 'I am in a meeting, can you call me back?', 'You have reached the right person.', 'I got your message yesterday.', 'We already use a voicemail tool.',
    'What is the reason for your call?',
  ]) assert.equal(machineIn(t), null, t);
});
test('a phone that screens its calls is told apart', () => {
  assert.equal(machineIn("Hi, if you record your name and reason for calling, I'll see if this person is available."), 'screening');
  assert.equal(machineIn('Please say your name, and why you are calling.'), 'screening');
});
const w = (who, text, at) => ({ who, text, at });
test('in a live call a person who comes on takes it back', () => {
  assert.equal(machineHeard([w('them', "You've reached Rob. Please leave a message.", 0)]), 'voicemail');
  assert.equal(machineHeard([w('them', "You've reached Rob. Please leave a message.", 0), w('you', 'Hi Rob, this is Farhan with a quick question about your crew schedule, call me back please.', 4000), w('them', 'To send this message, press one.', 30000)]), 'voicemail');
  assert.equal(machineHeard([w('them', 'Please leave a message after the tone.', 0), w('them', 'Hello? Hello, sorry about that, I just got to the phone in time, who is this calling me?', 6000)]), null);
  assert.equal(machineHeard([w('them', 'Record your name and reason for calling.', 0)]), 'screening');
  assert.equal(machineHeard([w('them', 'Record your name and reason for calling.', 0), w('you', 'Farhan, about the quote.', 3000), w('them', 'Hello?', 9000)]), null);
  assert.equal(machineHeard([w('them', 'Hello?', 0), w('you', 'Hi, is Rob there?', 1000), w('them', 'No he is out all day today at a job site over in Oakland, he should be back tomorrow morning', 3000), w('them', 'You can leave a message', 9000)]), null);
  assert.equal(machineHeard([]), null);
});
test('a saved transcript of a greeting is not a talk', () => {
  assert.equal(voicemailTalk("Notice: This call may be recorded for quality purposes.\nThem: You've reached Rob with Martin's Construction. Can't get to the phone right now. Please leave a message."), true);
  assert.equal(voicemailTalk('Speaker 1: Hello? Hello?\nSpeaker 2: We are sorry. There is no one available to take your call. Please leave a message after the tone.\nSpeaker 2: When you are finished, you may hang up or press one for more options.'), true);
  assert.equal(voicemailTalk('You: Hi Rob.\nRob: Hi, who is this?\nYou: Please leave a message after the tone, I heard, and then you picked up.'), false);
  assert.equal(voicemailTalk('Them: Please leave a message after the tone.\nThem: Hello, hi, sorry, I was outside with the kids and could not find my phone. What can I do for you today?'), false);
  assert.equal(voicemailTalk(null), false);
});
