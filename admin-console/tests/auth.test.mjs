import { test } from "node:test";
import assert from "node:assert/strict";
import { passwordProblems, hashPassword, verifyPassword, burnPasswordCheck } from "../lib/auth/password.ts";
import { generateTotpSecret, totpAt, totpUri, verifyTotp, normalizeTotpCode } from "../lib/auth/totp.ts";
import { generateRecoveryCodes, hashRecoveryCodes, consumeRecoveryCode, normalizeRecoveryCode } from "../lib/auth/recovery.ts";
import { encryptString, decryptString, safeEqual, fingerprint, deriveKey } from "../lib/auth/secrets.ts";
import {
  signSession, verifySession, signResetToken, verifyResetToken, signSetupState, verifySetupState, SESSION_TTL_S, RESET_TTL_S,
} from "../lib/auth/tokens.ts";
import {
  MAX_FAILED_ATTEMPTS, LOCKOUT_MS, isLocked, registerFailure, registerSuccess, attemptsLeft, lockMinutesLeft,
} from "../lib/auth/lockout.ts";

const KEY = "k".repeat(16) + "0123456789abcdef0123";
const SECRET = "s".repeat(40);
const NOW = Date.UTC(2026, 11, 19, 12, 0, 0);

test("password policy", () => {
  assert.deepEqual(passwordProblems("Str0ng!Passphrase"), []);
  assert.ok(passwordProblems("Short1!").includes("too_short"));
  assert.ok(passwordProblems("alllowercaseletters").includes("too_simple"));
  assert.ok(passwordProblems("aaaaaaaaaaaA1!").includes("repetitive"));
  assert.ok(passwordProblems("Founder-Name-2026!", "founder@example.com").includes("contains_email"));
  assert.ok(passwordProblems("Aa1!" + "x".repeat(70)).includes("too_long"));
  assert.ok(passwordProblems("Ünïcødé-Pässwörd-9").length === 0, "unicode counts by characters");
  assert.deepEqual(passwordProblems(undefined), ["too_short"]);
});

test("password hashing round trip", async () => {
  const h = await hashPassword("Str0ng!Passphrase", 4);
  assert.match(h, /^\$2[aby]\$04\$/);
  assert.equal(await verifyPassword("Str0ng!Passphrase", h), true);
  assert.equal(await verifyPassword("str0ng!Passphrase", h), false);
  assert.equal(await verifyPassword("x", null), false);
  assert.equal(await verifyPassword("x", "not-a-hash"), false);
  assert.equal(await burnPasswordCheck("anything"), false);
});

test("TOTP verify window and replay", () => {
  const s = generateTotpSecret();
  assert.match(s, /^[A-Z2-7]{32}$/);
  assert.match(totpUri(s, "me@example.com"), /^otpauth:\/\/totp\/.*secret=/);
  const step = Math.floor(NOW / 30000);
  const code = totpAt(s, NOW);
  assert.equal(verifyTotp(s, code, NOW), step);
  assert.equal(verifyTotp(s, ` ${code.slice(0, 3)} ${code.slice(3)} `, NOW), step, "spaces allowed");
  // One step of drift either way is accepted; two is not.
  assert.equal(verifyTotp(s, totpAt(s, NOW - 30000), NOW), step - 1);
  assert.equal(verifyTotp(s, totpAt(s, NOW + 30000), NOW), step + 1);
  const old = totpAt(s, NOW - 90000);
  if (old !== code && old !== totpAt(s, NOW - 30000) && old !== totpAt(s, NOW + 30000)) {
    assert.equal(verifyTotp(s, old, NOW), null);
  }
  // Replay: the same step cannot be used twice.
  assert.equal(verifyTotp(s, code, NOW, step), null);
  assert.equal(verifyTotp(s, "12345", NOW), null);
  assert.equal(verifyTotp(s, "abcdef", NOW), null);
  assert.equal(normalizeTotpCode("123-456"), "123456");
});

test("recovery codes: shape, hashing, single use", () => {
  const codes = generateRecoveryCodes();
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
  for (const c of codes) assert.match(c, /^[2-9A-HJKMNP-TV-Z]{5}-[2-9A-HJKMNP-TV-Z]{5}$/);
  const hashes = hashRecoveryCodes(codes, KEY);
  assert.ok(hashes.every((h) => /^[0-9a-f]{64}$/.test(h)));
  assert.ok(!hashes.some((h) => codes.includes(h)), "codes are not stored in clear");
  const r = consumeRecoveryCode(codes[3].toLowerCase().replace("-", " "), hashes, KEY);
  assert.equal(r.ok, true);
  assert.equal(r.remaining.length, 9);
  assert.equal(consumeRecoveryCode(codes[3], r.remaining, KEY).ok, false, "spent code fails");
  assert.equal(consumeRecoveryCode(codes[3], hashes, "x".repeat(40)).ok, false, "other key fails");
  assert.equal(consumeRecoveryCode("nope", hashes, KEY).ok, false);
  assert.equal(consumeRecoveryCode(codes[0], null, KEY).ok, false);
  assert.equal(normalizeRecoveryCode("ab"), null);
});

test("AES-GCM secret at rest and constant-time compare", () => {
  const ct = encryptString("JBSWY3DPEHPK3PXP", KEY);
  assert.match(ct, /^v1\./);
  assert.notEqual(ct, encryptString("JBSWY3DPEHPK3PXP", KEY), "random IV");
  assert.equal(decryptString(ct, KEY), "JBSWY3DPEHPK3PXP");
  assert.throws(() => decryptString(ct, "y".repeat(40)));
  const parts = ct.split(".");
  parts[3] = Buffer.from("tampered").toString("base64url");
  assert.throws(() => decryptString(parts.join("."), KEY));
  assert.throws(() => deriveKey("short", "x"));
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual("abc", "abd"), false);
  assert.equal(safeEqual("abc", "abcd"), false);
  assert.equal(safeEqual(undefined, "a"), false);
  assert.notEqual(fingerprint("a", "b"), fingerprint("ab", ""));
});

test("session sign/verify", async () => {
  const t = await signSession("Me@Example.com", "v1", SECRET, NOW);
  const c = await verifySession(t, SECRET, NOW + 1000);
  assert.equal(c.email, "me@example.com");
  assert.equal(c.sv, "v1");
  assert.equal(c.exp, Math.floor(NOW / 1000) + SESSION_TTL_S);
  assert.equal(await verifySession(t, SECRET, NOW + SESSION_TTL_S * 1000 + 1000), null, "expired");
  assert.equal(await verifySession(t, "z".repeat(40), NOW), null, "wrong secret");
  assert.equal(await verifySession(t.slice(0, -2) + "xx", SECRET, NOW), null, "tampered");
  assert.equal(await verifySession(null, SECRET, NOW), null);
  await assert.rejects(signSession("a@b.c", "v", "short", NOW), /32 bytes/);
  // Purpose separation: a reset token is not a session.
  const r = await signResetToken("me@example.com", "pv", SECRET, NOW);
  assert.equal(await verifySession(r, SECRET, NOW), null);
  assert.deepEqual(await verifyResetToken(r, SECRET, NOW), { email: "me@example.com", pv: "pv" });
  assert.equal(await verifyResetToken(r, SECRET, NOW + RESET_TTL_S * 1000 + 1000), null, "reset link expires in 30 min");
  assert.equal(await verifyResetToken(t, SECRET, NOW), null);
  const s = await signSetupState("me@example.com", { ph: "h", ts: "t" }, SECRET, NOW);
  assert.deepEqual(await verifySetupState(s, SECRET, NOW), { email: "me@example.com", ph: "h", ts: "t" });
  assert.equal(await verifySetupState(r, SECRET, NOW), null);
  const tr = await signSetupState("me@example.com", { ph: "fp", ts: "t" }, SECRET, NOW, "totp");
  assert.equal(await verifySetupState(tr, SECRET, NOW), null, "authenticator-reset state is not first-run state");
  assert.equal((await verifySetupState(tr, SECRET, NOW, "totp")).ph, "fp");
});

test("lockout after 5 failures for 15 minutes", () => {
  let s = registerSuccess();
  for (let i = 1; i < MAX_FAILED_ATTEMPTS; i++) {
    s = registerFailure(s, NOW);
    assert.equal(s.lockedNow, false);
    assert.equal(attemptsLeft(s, NOW), MAX_FAILED_ATTEMPTS - i);
  }
  s = registerFailure(s, NOW);
  assert.equal(s.lockedNow, true);
  assert.equal(s.lockedUntil, NOW + LOCKOUT_MS);
  assert.equal(isLocked(s, NOW + LOCKOUT_MS - 1), true);
  assert.equal(lockMinutesLeft(s, NOW + 60_000), 14);
  assert.equal(attemptsLeft(s, NOW), 0);
  const during = registerFailure(s, NOW + 1000);
  assert.equal(during.lockedUntil, s.lockedUntil, "failures during a lock do not extend it");
  assert.equal(isLocked(s, NOW + LOCKOUT_MS), false);
  const after = registerFailure(s, NOW + LOCKOUT_MS + 1);
  assert.deepEqual({ ...after }, { failedAttempts: 1, lockedUntil: null, lockedNow: false }, "fresh count after the lock");
  assert.deepEqual(registerSuccess(), { failedAttempts: 0, lockedUntil: null });
});
