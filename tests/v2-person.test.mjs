import test from 'node:test';
import assert from 'node:assert/strict';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://store.example.co';
const { googlePicture, ownName, passwordProblem, pictureOf, safePicture, waysIn } = await import('../lib/v2/person.ts');
const G = 'https://lh3.googleusercontent.com/a/abc=s96-c', OWN = 'https://store.example.co/storage/v1/object/public/profile-pictures/u1/x.jpg';

test('what someone chose here wins over what Google writes at every sign-in', () => {
  assert.equal(ownName({ user_metadata: { full_name: 'F Idrees', name: 'F', own_name: ' Farhan ' } }), 'Farhan');
  assert.equal(ownName({ user_metadata: { full_name: 'F Idrees' } }), 'F Idrees');
  assert.equal(ownName(null), '');
  assert.equal(pictureOf({ user_metadata: { avatar_url: G } }), G);
  assert.equal(pictureOf({ user_metadata: { picture: G } }), G);
  assert.equal(pictureOf({ user_metadata: { avatar_url: G, own_picture: OWN } }), OWN);
  assert.equal(pictureOf({ user_metadata: { avatar_url: G, own_picture: '' } }), null);
  assert.equal(googlePicture({ user_metadata: { avatar_url: G, own_picture: '' } }), G);
  assert.equal(pictureOf({}), null);
});
test('pictures from anywhere else are never loaded', () => {
  for (const bad of ['http://lh3.googleusercontent.com/a', 'https://evil.example/x.png', 'https://lh3.googleusercontent.com.evil.example/a', 'https://store.example.co/storage/v1/object/public/other/x.jpg', 'javascript:alert(1)', 'data:image/png;base64,AA', 7, null]) assert.equal(safePicture(bad), null, String(bad));
  assert.equal(safePicture(OWN), OWN);
});
test('ways to sign in', () => {
  assert.deepEqual(waysIn({ identities: [{ provider: 'google' }] }), { google: true, password: false });
  assert.deepEqual(waysIn({ identities: [{ provider: 'google' }], user_metadata: { password_set: true } }), { google: true, password: true });
  assert.deepEqual(waysIn({ app_metadata: { providers: ['email', 'google'] } }), { google: true, password: true });
});
test('a problem is said in plain words', () => {
  assert.match(passwordProblem('invalid_credentials'), /current password/);
  assert.match(passwordProblem(undefined), /Try again/);
});
