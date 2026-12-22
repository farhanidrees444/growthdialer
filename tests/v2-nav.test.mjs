import test from 'node:test';
import assert from 'node:assert/strict';
import { registryProblems, placesFor, tabsFor, findPage, crumbsFor, pagesFor } from '../lib/nav.ts';

test('the registry follows its own rules', () => {
  assert.deepEqual(registryProblems(), []);
});

test('a rep sees the calling places in the fixed order, with Settings last', () => {
  assert.deepEqual(placesFor('rep').map((p) => p.label), ['Home', 'Dialer', 'Inbox', 'People', 'Calls', 'Settings']);
});

test('pages marked soon are in no menu, and a place with nothing ready is hidden', () => {
  assert.equal(pagesFor('admin').some((p) => p.status === 'soon'), false);
  assert.equal(placesFor('admin').some((p) => p.id === 'team'), false);
});

test('billing is for admins only', () => {
  assert.equal(tabsFor('settings', 'rep').some((p) => p.href === '/v2/billing'), false);
  assert.equal(tabsFor('settings', 'admin').some((p) => p.href === '/v2/billing'), true);
});

test('an address finds its page, and a sub-page names its parent', () => {
  assert.equal(findPage('/v2')?.label, 'Home');
  assert.equal(findPage('/v2/settings/texting')?.label, 'Texting');
  assert.equal(findPage('/v2/leads/import/')?.label, 'Import leads');
  const crumbs = crumbsFor('/v2/leads/import');
  assert.equal(crumbs?.place.label, 'People');
  assert.equal(crumbs?.parent?.label, 'Leads');
  assert.equal(findPage('/v2/nowhere'), null);
});
