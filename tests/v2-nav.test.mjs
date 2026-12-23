import test from 'node:test';
import assert from 'node:assert/strict';
import { registryProblems, placesFor, tabsFor, findPage, crumbsFor, pagesFor } from '../lib/nav.ts';

test('the registry follows its own rules', () => {
  assert.deepEqual(registryProblems(), []);
});

test('a rep sees the calling places in the fixed order, under their headings', () => {
  assert.deepEqual(placesFor('rep').map((p) => p.label), ['Home', 'Dialer', 'Inbox', 'Texts', 'Leads', 'Calls', 'Reports', 'Numbers', 'Settings']);
  assert.deepEqual([...new Set(placesFor('rep').map((p) => p.group))], [undefined, 'Calling', 'Results', 'Setup']);
});

test('pages marked soon are in no menu, and a place with nothing ready is hidden', () => {
  assert.equal(pagesFor('admin').some((p) => p.status === 'soon'), false);
  assert.equal(placesFor('admin').some((p) => p.id === 'team'), false);
});

test('the receptionist shows only for accounts that have it', () => {
  assert.equal(placesFor('rep').some((p) => p.id === 'receptionist'), false);
  const places = placesFor('rep', ['receptionist']);
  assert.equal(places.find((p) => p.id === 'receptionist')?.group, 'AI');
  assert.deepEqual([...new Set(places.map((p) => p.group))], [undefined, 'Calling', 'AI', 'Results', 'Setup']);
});

test('billing is for admins only', () => {
  assert.equal(tabsFor('settings', 'rep').some((p) => p.href === '/v2/billing'), false);
  assert.equal(tabsFor('settings', 'admin').some((p) => p.href === '/v2/billing'), true);
});

test('an address finds its page, and a sub-page names its parent', () => {
  assert.equal(findPage('/v2')?.label, 'Home');
  assert.equal(findPage('/v2/settings/texting')?.label, 'Setup');
  assert.equal(findPage('/v2/leads/import/')?.label, 'Import leads');
  const crumbs = crumbsFor('/v2/leads/import');
  assert.equal(crumbs?.place.label, 'Leads');
  assert.equal(crumbs?.parent?.label, 'Leads');
  assert.equal(findPage('/v2/nowhere'), null);
});

test('the lines under a place open pages the role can see', () => {
  const settings = (role) => placesFor(role).find((p) => p.id === 'settings').sub.map((l) => l.label);
  assert.deepEqual(settings('rep'), ['General']);
  assert.deepEqual(settings('admin'), ['General', 'Plan and billing']);
  assert.deepEqual(placesFor('rep').find((p) => p.id === 'dialer').sub.map((l) => l.act), ['dialer:power', 'dialer:parallel', 'dialer:one']);
});
