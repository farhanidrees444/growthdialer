/**
 * Symmetric crypto for the console: AES-256-GCM for the TOTP secret at rest,
 * HMAC-SHA256 for recovery-code hashes, and constant-time string compare.
 * No local imports so it runs under `node --experimental-strip-types --test`.
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const MIN_KEY_CHARS = 32;

/** 32-byte key from the env string (any format, at least 32 chars). */
export function deriveKey(material: string, purpose: string): Buffer {
  if (typeof material !== 'string' || material.length < MIN_KEY_CHARS) {
    throw new Error('Key material is missing or shorter than 32 characters');
  }
  return createHash('sha256').update(`gd-console:${purpose}:`).update(material).digest();
}

/** "v1.<iv>.<tag>.<ciphertext>" (base64url parts). */
export function encryptString(plain: string, keyMaterial: string): string {
  const key = deriveKey(keyMaterial, 'aes-gcm');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), ct.toString('base64url')].join('.');
}

/** Throws when the payload was tampered with or the key is wrong. */
export function decryptString(payload: string, keyMaterial: string): string {
  const [v, iv, tag, ct] = String(payload).split('.');
  if (v !== 'v1' || !iv || !tag || ct == null) throw new Error('Unsupported ciphertext');
  const key = deriveKey(keyMaterial, 'aes-gcm');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ct, 'base64url')), decipher.final()]).toString('utf8');
}

/** Constant-time equality of two strings (lengths hidden by hashing first). */
export function safeEqual(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb) && a.length === b.length;
}

export function hmacHex(value: string, keyMaterial: string, purpose: string): string {
  return createHmac('sha256', deriveKey(keyMaterial, purpose)).update(value).digest('hex');
}

/** Short fingerprint used as the session version (changes when the password or authenticator changes). */
export function fingerprint(...parts: (string | null | undefined)[]): string {
  const h = createHash('sha256');
  for (const p of parts) h.update(p ?? '').update('\u0000');
  return h.digest('base64url').slice(0, 22);
}
