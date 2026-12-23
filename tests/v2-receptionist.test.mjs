import test from 'node:test';
import assert from 'node:assert/strict';
import { greeting, instructions, summaryOf, transcriptOf, isDeskMessage, clean, MESSAGE_FIELDS, earlySummary, turnsIn, CUT_SHORT, SILENT, unanswered } from '../lib/v2/receptionist.ts';

test('the greeting names the business and says it is automated', () => {
  assert.match(greeting('Northwind'), /^Thanks for calling Northwind\./);
  assert.match(greeting(''), /automated assistant/);
});

test('the instructions carry the notes and forbid prices and bookings', () => {
  const text = instructions({ business: 'Northwind', notes: 'Open 9 to 5.' });
  assert.match(text, /Northwind/);
  assert.match(text, /Open 9 to 5\./);
  assert.match(text, /quote prices/);
  assert.equal(instructions({ business: '', notes: '' }).includes('Notes from the business'), false);
});

test('only the name and the reason are required', () => {
  assert.deepEqual(MESSAGE_FIELDS.required, ['caller_name', 'reason']);
});

test('the summary reads as a sentence, with the call back time when given', () => {
  assert.equal(summaryOf({ caller_name: 'Dana', reason: 'a quote for five seats.', callback_time: 'tomorrow morning' }), 'Dana called about: a quote for five seats. Call back: tomorrow morning.');
  assert.equal(summaryOf({ reason: 'pricing' }), 'The caller called about: pricing.');
  assert.equal(summaryOf({ caller_name: 'Dana' }), 'Dana called and left no reason.');
  assert.equal(summaryOf(null), 'The caller did not leave a message.');
});

test('the transcript starts with the receptionist and skips empty or system turns', () => {
  const text = transcriptOf([{ role: 'system', content: 'x' }, { role: 'user', content: ' Dana  here ' }, { role: 'assistant', content: 'Why are you calling?' }, { role: 'user', content: '' }], 'Hello.');
  assert.equal(text, 'Receptionist: Hello.\nCaller: Dana here\nReceptionist: Why are you calling?');
  assert.equal(transcriptOf(undefined, 'Hello.'), 'Receptionist: Hello.');
  assert.equal(isDeskMessage(text), true);
  assert.equal(isDeskMessage('Speaker 1: hi'), false);
});

test('text is trimmed to its limit', () => {
  assert.equal(clean('  a   b  ', 3), 'a b');
  assert.equal(clean(5, 10), '');
});

test('a message cut short keeps what the caller said', () => {
  assert.equal(earlySummary([{ role: 'assistant', content: 'Name?' }, { role: 'user', content: 'Dana from Whitlock.' }]), `${CUT_SHORT} The caller said: "Dana from Whitlock."`);
  assert.equal(earlySummary([{ role: 'assistant', content: 'Name?' }]), SILENT);
  assert.ok(earlySummary([{ role: 'user', content: 'x'.repeat(400) }]).length < 290);
  assert.equal(turnsIn([{ role: 'system' }, { role: 'user' }, { role: 'assistant' }]), 2);
  assert.equal(turnsIn(null), 0);
});

test('a silent line is counted from the end of the conversation', () => {
  const a = { role: 'assistant', content: 'Still there?' }, u = { role: 'user', content: 'Yes' };
  assert.equal(unanswered([a, a, a]), 3);
  assert.equal(unanswered([a, a, u, a]), 1);
  assert.equal(unanswered([a, u]), 0);
  assert.equal(unanswered(undefined), 0);
});
