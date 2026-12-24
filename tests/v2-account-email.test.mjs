import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { confirmLink, emailFrom } from '../lib/auth/account-link.ts';

test('links open our own app and carry the key', () => {
  const url = new URL(confirmLink('https://app.growthdialer.com', 'abc123', 'signup', '/dashboard'));
  assert.equal(url.origin + url.pathname, 'https://app.growthdialer.com/auth/confirm');
  assert.equal(url.searchParams.get('key'), 'abc123');
});
test('an email address is cleaned, and anything else refused', () => {
  assert.equal(emailFrom('  Farhan+Trial@Gmail.com '), 'farhan+trial@gmail.com');
  for (const bad of ['', 'x', 'a@b', '<a@b.co>', null, 'a b@c.co']) assert.equal(emailFrom(bad), null, String(bad));
});
test('our emails name no supplier, and the app never asks a supplier to write to people', () => {
  assert.doesNotMatch(readFileSync('lib/email/account.ts', 'utf8'), /supabase|telnyx|resend|whop/i);
  for (const f of ['components/auth/AuthExperience.tsx', 'components/auth/PasswordRecovery.tsx', 'components/v2/account-settings.tsx']) assert.doesNotMatch(readFileSync(f, 'utf8'), /auth\.signUp\(|resetPasswordForEmail/, f);
});
