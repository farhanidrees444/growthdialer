/**
 * Some SIP connections present ANI/DNIS as several formats in one field, e.g.
 * "+15551234567 / 5551234567" (E.164 / National). Stripping non-digits from
 * the whole string would concatenate both into a bogus 20+ digit number, so
 * pick a single segment first: prefer the one in E.164 form (leading '+'),
 * else the first segment that contains digits. Plain values pass through.
 */
export function primaryPhoneSegment(raw: string): string {
  // "sip:+15551234567@sip.example.com;user=phone" -> "+15551234567" (the host
  // may be an IP address, whose digits must never leak into the number).
  const sipUser = raw.trim().match(/^sips?:([^@;]+)@/i);
  if (sipUser) return sipUser[1];
  if (!/[/,]/.test(raw)) return raw;
  const segments = raw.split(/[/,]/).map((s) => s.trim()).filter(Boolean);
  return (
    segments.find((s) => /^\+\d/.test(s))
    ?? segments.find((s) => /\d/.test(s))
    ?? raw
  );
}

/** Normalize a raw phone string to E.164 (+digits only). */
export function normalizeE164(raw: string): string {
  const digits = primaryPhoneSegment(raw).replace(/\D/g, '');
  return digits ? `+${digits}` : raw.trim();
}

/** True when the value looks like a dialable PSTN caller ID (not SIP/anonymous). */
export function isValidCallerPhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.includes('anonymous') || trimmed.includes('@') || lower.startsWith('sip:')) {
    return false;
  }
  const digits = phoneDigits(trimmed);
  return digits.length >= 10;
}

/** Inbound PSTN caller ID — null when blocked, private, or non-numeric. */
export function normalizeInboundCallerId(raw: string): string | null {
  // Withheld caller ID stays withheld even if a number rides along.
  if (raw.toLowerCase().includes('anonymous')) return null;
  const segment = primaryPhoneSegment(raw.trim());
  if (!isValidCallerPhone(segment)) return null;
  // A bare 10-digit national number (no '+') is NANP — prefix the country
  // code so it matches E.164-stored leads and numbers. Values that already
  // carry '+' or another length are left as-is.
  const digits = phoneDigits(segment);
  if (!segment.startsWith('+') && digits.length === 10) return `+1${digits}`;
  return normalizeE164(segment);
}

/** Human label for inbound overlay when caller ID is missing or blocked. */
export function formatInboundCallerDisplay(raw: string | null | undefined): string {
  if (!raw?.trim()) return 'Unknown / Blocked';
  const trimmed = raw.trim();
  if (/^restricted@/i.test(trimmed) || /^anonymous@/i.test(trimmed) || /^private@/i.test(trimmed)) {
    return 'Restricted / Private';
  }
  if (trimmed.includes('@') && !isValidCallerPhone(trimmed)) {
    const user = trimmed.split('@')[0];
    return user ? `${user} (blocked ID)` : 'Unknown / Blocked';
  }
  if (!isValidCallerPhone(trimmed)) return 'Unknown / Blocked';
  const m = normalizeE164(trimmed).match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  if (m) return `+1 (${m[1]}) ${m[2]}-${m[3]}`;
  return normalizeE164(trimmed);
}

/** Strip to digits for fuzzy comparison. */
export function phoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

/** Common stored formats for the same NANP / E.164 number. */
export function buildPhoneVariants(e164: string): string[] {
  const digits = phoneDigits(e164);
  const set = new Set<string>();
  if (e164.trim()) set.add(e164.trim());
  if (digits) {
    set.add(`+${digits}`);
    set.add(digits);
    if (digits.length === 11 && digits.startsWith('1')) {
      set.add(`+1${digits.slice(1)}`);
      set.add(digits.slice(1));
    }
    if (digits.length === 10) {
      set.add(`+1${digits}`);
    }
  }
  return [...set];
}
