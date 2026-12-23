import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The pure reader, lifted from the file so the test runs without the app's imports.
const src = readFileSync(new URL('../lib/v2/country-facts.ts', import.meta.url), 'utf8');
assert.match(src, /export function readCountryFacts/);
const { readCountryFacts } = await import('./helpers/country-facts-reader.mjs');

test('price, calls, texts and needs are read from the service answers', () => {
  const numbers = { data: [{ phone_number: '+4930123', features: [{ name: 'voice' }, { name: 'sms' }], cost_information: { monthly_cost: '2.00000' } }] };
  const requirements = { data: [
    { action: 'ordering', phone_number_type: 'local', requirements_types: [{ name: 'Proof of address', type: 'document' }, { name: 'Address', type: 'address' }, { name: 'proof of address', type: 'document' }] },
    { action: 'porting', phone_number_type: 'local', requirements_types: [{ name: 'Letter of authorisation', type: 'document' }] },
  ] };
  assert.deepEqual(readCountryFacts('DE', numbers, requirements), {
    country: 'DE', available: true, monthly: 2.4, calls: true, texts: true,
    needs: [{ label: 'Proof of address', kind: 'document' }, { label: 'Address', kind: 'address' }],
  });
});

test('nothing on offer and nothing asked reads as such', () => {
  assert.deepEqual(readCountryFacts('ZZ', { data: [] }, null), { country: 'ZZ', available: false, monthly: null, calls: false, texts: false, needs: [] });
  assert.equal(readCountryFacts('US', { data: [{ features: ['voice'] }] }, { data: [] }).texts, false);
});

test('needs are also read from the number itself', () => {
  const numbers = { data: [{ features: [{ name: 'voice' }], regulatory_requirements: [{ label: 'Address', field_type: 'address' }, { label: 'ID copy', field_type: 'document' }, { label: 'Contact name', field_type: 'textual' }] }] };
  const groups = { data: [{ action: 'ordering', phone_number_type: 'local', regulatory_requirements: [{ label: 'ID copy', field_type: 'document' }] }] };
  assert.deepEqual(readCountryFacts('GB', numbers, groups).needs, [
    { label: 'ID copy', kind: 'document' }, { label: 'Address', kind: 'address' }, { label: 'Contact name', kind: 'details' },
  ]);
});
