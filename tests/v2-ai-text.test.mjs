import test from 'node:test';
import assert from 'node:assert/strict';
import { nameSpeakers, summaryText } from '../lib/v2/ai-text.ts';

test('a summary reads as sentences however it was saved', () => {
  assert.equal(summaryText('["One.","Two."]'), 'One. Two.');
  assert.equal(summaryText(['One.', 'Two.']), 'One. Two.');
  assert.equal(summaryText('[draft] Plain'), '[draft] Plain');
  assert.equal(summaryText(['Wants a price', 'Asked "when?"', '', 'Ends in January.']), 'Wants a price. Asked "when?" Ends in January.');
  assert.equal(summaryText(null), null);
});

test('speakers get names by the side that was recorded first', () => {
  const t = 'Speaker 1: Hi.\nSpeaker 2: Hello.';
  assert.equal(nameSpeakers(t, 'you', 'Dev Anand'), 'You: Hi.\nDev: Hello.');
  assert.equal(nameSpeakers(t, 'them', '+14155550100'), 'Them: Hi.\nYou: Hello.');
  assert.equal(nameSpeakers(t, null, 'Dev'), t);
});

test('the recording notice is not put in anyone\'s mouth', () => {
  const t = 'Speaker 1: This call may be recorded for quality purposes. Hi there.\nSpeaker 2: Hello.';
  assert.equal(nameSpeakers(t, 'you', 'Dev'), 'Notice: This call may be recorded for quality purposes.\nYou: Hi there.\nDev: Hello.');
  assert.equal(nameSpeakers('Speaker 1: this call may be recorded for quality purposes', null, 'Dev'), 'Notice: this call may be recorded for quality purposes');
});
