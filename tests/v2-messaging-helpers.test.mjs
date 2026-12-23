import test from 'node:test';
import assert from 'node:assert/strict';
import { draftUseCase, problemsInUseCase, reviewChecks, websiteWording, EMPTY_BUSINESS, EMPTY_USE_CASE } from '../lib/v2/messaging-form.ts';

const biz = { ...EMPTY_BUSINESS, brandName: 'Northwind', legalName: 'Northwind LLC', website: 'https://www.northwind.com/about', email: 'ana@northwind.com' };

test('the written draft passes the form checks and every review check', () => {
  for (const kind of ['CUSTOMER_CARE', 'MARKETING', 'ACCOUNT_NOTIFICATION', 'MIXED']) {
    const u = { ...EMPTY_USE_CASE, useCase: kind, ...draftUseCase(biz, kind) };
    assert.deepEqual(problemsInUseCase(u), {}, kind);
    assert.ok(reviewChecks(biz, u).every((c) => c.ok), kind);
    assert.doesNotMatch(JSON.stringify(u), /10DLC|A2P|Telnyx/i);
  }
});

test('review checks catch the common reasons for a refusal', () => {
  const good = { ...EMPTY_USE_CASE, ...draftUseCase(biz, 'CUSTOMER_CARE') };
  const texts = (b, u) => reviewChecks(b, u).filter((c) => !c.ok).map((c) => c.text);
  assert.deepEqual(texts(biz, { ...good, sample2: 'Hi Sam, your details are ready. Reply STOP to opt out.' }), ['Your business name is in both examples']);
  assert.deepEqual(texts(biz, { ...good, sample1: 'Hi Sam, this is Ana from Northwind. See you at 3 PM.' }), ['Both examples say how to stop']);
  assert.deepEqual(texts(biz, { ...good, sample1: `${good.sample1} bit.ly/abc` }), ['No shortened links in the examples']);
  assert.deepEqual(texts({ ...biz, email: 'ana@gmail.com' }, good), ['Your business email is on your website’s domain']);
  assert.equal(reviewChecks(EMPTY_BUSINESS, EMPTY_USE_CASE).some((c) => c.ok), false);
});

test('website wording names the business and the purpose', () => {
  const w = websiteWording(biz, 'ACCOUNT_NOTIFICATION');
  assert.match(w.consent, /from Northwind about appointment and account reminders/);
  assert.match(w.consent, /Reply STOP to opt out or HELP for help/);
  assert.match(w.privacy, /^Northwind does not sell or share/);
});

test('website wording reads well before a name is entered', () => {
  assert.match(websiteWording(EMPTY_BUSINESS, 'MIXED').privacy, /^We do not sell or share/);
});
