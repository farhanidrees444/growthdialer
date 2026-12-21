import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanBusiness, cleanUseCase, businessProblems, problemsInUseCase } from '../lib/v2/messaging-form.ts';

const good = {
  entityType: 'PRIVATE_PROFIT', legalName: 'Northwind Logistics LLC', brandName: 'Northwind', ein: '12-3456789', industry: 'TRANSPORTATION',
  website: 'https://northwind.example', phone: '+1 (415) 555-0100', email: 'ops@northwind.example',
  street: '1 Market St', city: 'San Francisco', state: 'ca', postalCode: '94105',
};

test('a complete business passes, with EIN digits and state normalised', () => {
  const b = cleanBusiness(good);
  assert.equal(b.ein, '123456789');
  assert.equal(b.state, 'CA');
  assert.deepEqual(businessProblems(b), {});
});

test('missing or wrong fields are named', () => {
  const p = businessProblems(cleanBusiness({ ...good, ein: '123', website: 'northwind', postalCode: '9410', phone: '4155550100' }));
  assert.deepEqual(Object.keys(p).sort(), ['ein', 'phone', 'postalCode', 'website']);
});

test('a sole proprietor does not need an EIN', () => {
  assert.equal(businessProblems(cleanBusiness({ ...good, entityType: 'SOLE_PROPRIETOR', ein: '' })).ein, undefined);
});

test('unknown choices fall back and unknown fields are dropped', () => {
  const b = cleanBusiness({ ...good, entityType: 'HACK', industry: 'NOPE', extra: 'x' });
  assert.equal(b.entityType, 'PRIVATE_PROFIT');
  assert.equal(b.industry, 'PROFESSIONAL');
  assert.equal('extra' in b, false);
});

test('use case needs real descriptions and two different samples', () => {
  const same = 'Hi Sam, this is Ana from Northwind. Your pickup is confirmed for 3 PM.';
  const u = cleanUseCase({ useCase: 'CUSTOMER_CARE', description: 'short', optIn: 'People give their number on a call and agree to get a follow-up text.', sample1: same, sample2: same });
  assert.deepEqual(Object.keys(problemsInUseCase(u)).sort(), ['description', 'sample2']);
});
