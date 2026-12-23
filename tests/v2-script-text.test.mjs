import test from 'node:test';
import assert from 'node:assert/strict';
import { fillScript } from '../lib/v2/script-text.ts';

test('the script is filled with the lead, and reads well without details', () => {
  assert.equal(fillScript('Hi {name}, how is {company}?', { name: 'Dev Anand', company: 'Northwind' }), 'Hi Dev, how is Northwind?');
  assert.equal(fillScript('Hi {name}, how is {company}?', { name: null, company: null }), 'Hi, how is your company?');
  assert.equal(fillScript('{name}!', { name: '', company: '' }), 'there!');
});
