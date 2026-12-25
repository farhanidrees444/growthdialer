import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONSENT_CHANGE_EVENT,
  CONSENT_STORAGE_KEY,
  browserPrivacySignal,
  onConsentChange,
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

/** Runs `fn` as if in a browser with this navigator. */
function inBrowser(nav, fn) {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
  globalThis.window = new EventTarget();
  try { fn(globalThis.window); } finally {
    delete globalThis.window;
    if (before) Object.defineProperty(globalThis, 'navigator', before); else delete globalThis.navigator;
  }
}

test('the browser signals are read: Do-Not-Track and Global Privacy Control', () => {
  inBrowser({ doNotTrack: '1' }, () => assert.equal(browserPrivacySignal(), true));
  inBrowser({ globalPrivacyControl: true }, () => assert.equal(browserPrivacySignal(), true));
  inBrowser({ doNotTrack: '0', globalPrivacyControl: false }, () => assert.equal(browserPrivacySignal(), false));
});

test('an accept is announced as a decline while a privacy signal is on', () => {
  for (const [nav, want] of [[{ globalPrivacyControl: true }, 'denied'], [{}, 'granted']]) {
    inBrowser(nav, (win) => {
      const heard = [];
      win.addEventListener(CONSENT_CHANGE_EVENT, (e) => heard.push(e.detail));
      saveConsent('granted', memoryStore());
      assert.deepEqual(heard, [want]);
    });
  }
});

test('a choice made in another tab reaches this one', () => {
  inBrowser({}, (win) => {
    const heard = [];
    const off = onConsentChange((c) => heard.push(c));
    const fromTab = (key, newValue) => win.dispatchEvent(Object.assign(new Event('storage'), { key, newValue }));
    fromTab(CONSENT_STORAGE_KEY, 'denied'); fromTab('other', 'granted'); fromTab(CONSENT_STORAGE_KEY, null);
    off();
    fromTab(CONSENT_STORAGE_KEY, 'granted');
    assert.deepEqual(heard, ['denied']);
  });
});
