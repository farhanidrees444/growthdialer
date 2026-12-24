import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONSENT_STORAGE_KEY,
  parseConsent,
  readStoredConsent,
  resolveConsent,
  saveConsent,
  shouldShowBanner,
} from '../../lib/analytics/consent.ts';

function memoryStore() {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
}

test('only "granted" and "denied" are valid stored answers', () => {
  assert.equal(parseConsent('granted'), 'granted');
  assert.equal(parseConsent('denied'), 'denied');
  assert.equal(parseConsent(null), 'unset');
  assert.equal(parseConsent('yes'), 'unset');
});

test('Do-Not-Track / GPC always means no analytics, even after an earlier accept', () => {
  assert.equal(resolveConsent('granted', true), 'denied');
  assert.equal(resolveConsent('unset', true), 'denied');
  assert.equal(resolveConsent('granted', false), 'granted');
  assert.equal(resolveConsent('unset', false), 'unset');
});

test('banner shows only while nothing is decided and no privacy signal is sent', () => {
  assert.equal(shouldShowBanner('unset', false), true);
  assert.equal(shouldShowBanner('unset', true), false);
  assert.equal(shouldShowBanner('granted', false), false);
  assert.equal(shouldShowBanner('denied', false), false);
});

test('a saved choice is read back; blocked storage never throws', () => {
  const store = memoryStore();
  assert.equal(readStoredConsent(store), 'unset');
  saveConsent('granted', store);
  assert.equal(store.getItem(CONSENT_STORAGE_KEY), 'granted');
  assert.equal(readStoredConsent(store), 'granted');
  saveConsent('denied', store);
  assert.equal(readStoredConsent(store), 'denied');

  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.equal(readStoredConsent(blocked), 'unset');
  assert.doesNotThrow(() => saveConsent('granted', blocked));
});
