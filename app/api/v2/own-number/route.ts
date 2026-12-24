import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { TelephonyHttpError, telephonyRequest } from '@/lib/telephony/telnyx/http';
import { countOutboundCallsToday } from '@/lib/dialer/resolve-caller-id';
import { codeFrom, ownNumberFrom } from '@/lib/v2/own-number';

const say = (error: string, status: number) => NextResponse.json({ error }, { status });
const TAKEN = 'This number is already in use on GrowthDialer.';

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { user, service: createServiceClient() };
}

/** The number you call from while you have no business number. */
export async function GET() {
  const { user, service } = await signedIn();
  if (!user) return say('Unauthorized', 401);
  if (!service) return NextResponse.json({ ready: false, number: null, pending: null });
  const { data, error } = await service.from('own_numbers').select('phone_number, status').eq('user_id', user.id).maybeSingle();
  if (error) return NextResponse.json({ ready: false, number: null, pending: null });
  const number = data?.status === 'verified' ? (data.phone_number as string) : null;
  const today = number ? (await countOutboundCallsToday(service, user.id, [number]))[number] ?? 0 : 0;
  return NextResponse.json({ ready: true, today, number, pending: data?.status === 'pending' ? data.phone_number : null });
}

/** Sends a code to the number, by text or by a call that reads it out. */
export async function POST(request: NextRequest) {
  const { user, service } = await signedIn();
  if (!user) return say('Unauthorized', 401);
  if (!service) return say('Not available right now.', 503);
  const body = (await request.json().catch(() => ({}))) as { phone?: unknown; by?: unknown };
  const phone = ownNumberFrom(body.phone);
  if (!phone) return say('Write the full number. Outside the US and Canada, start with + and the country code.', 400);
  const by = body.by === 'call' ? 'call' : 'sms';

  const { data: mine, error } = await service.from('own_numbers').select('phone_number, status').eq('user_id', user.id).maybeSingle();
  if (error) return say('Not available right now.', 503);
  if (mine?.status === 'verified') return say('Remove your current number first.', 409);
  const [{ data: other }, { data: business }] = await Promise.all([
    service.from('own_numbers').select('user_id').eq('phone_number', phone).eq('status', 'verified').limit(1).maybeSingle(),
    service.from('purchased_numbers').select('id').eq('phone_number', phone).neq('status', 'released').limit(1).maybeSingle(),
  ]);
  if (other || business) return say(TAKEN, 409);

  // Codes cost money and reach a real phone: few per account, and few per number whoever asks.
  const limited = (await enforceRateLimit(request, 'ownNumberCode', user.id)) ?? (await enforceRateLimit(request, 'ownNumberPhone', phone));
  if (limited) return say('Too many codes were sent today. Try again tomorrow.', 429);

  try {
    await telephonyRequest('/verified_numbers', { method: 'POST', body: JSON.stringify({ phone_number: phone, verification_method: by }) });
  } catch (err) {
    console.error('[own-number] code not sent:', err instanceof TelephonyHttpError ? `${err.status} ${err.body.slice(0, 300)}` : err);
    return say(by === 'sms' ? 'We could not text this number. Try the call instead.' : 'We could not call this number. Check it and try again.', 502);
  }
  const { error: saved } = await service.from('own_numbers').upsert({ user_id: user.id, phone_number: phone, status: 'pending', sent_at: new Date().toISOString(), verified_at: null }, { onConflict: 'user_id' });
  if (saved) { console.error('[own-number] not saved:', saved.message); return say('Something went wrong. Try again.', 500); }
  return NextResponse.json({ pending: phone });
}

/** Checks the code. */
export async function PUT(request: NextRequest) {
  const { user, service } = await signedIn();
  if (!user) return say('Unauthorized', 401);
  if (!service) return say('Not available right now.', 503);
  const code = codeFrom(((await request.json().catch(() => ({}))) as { code?: unknown }).code);
  if (!code) return say('Write the code you got.', 400);
  if (await enforceRateLimit(request, 'ownNumberCheck', user.id)) return say('Too many tries. Wait ten minutes, then try again.', 429);
  const { data: row } = await service.from('own_numbers').select('phone_number, status').eq('user_id', user.id).maybeSingle();
  if (!row || row.status !== 'pending') return say('Ask for a new code first.', 409);
  try {
    await telephonyRequest(`/verified_numbers/${encodeURIComponent(row.phone_number)}/actions/verify`, { method: 'POST', body: JSON.stringify({ verification_code: code }) });
  } catch (err) {
    const wrong = err instanceof TelephonyHttpError && err.status >= 400 && err.status < 500 && ![401, 403, 429].includes(err.status);
    if (!wrong) console.error('[own-number] code not checked:', err instanceof TelephonyHttpError ? `${err.status} ${err.body.slice(0, 300)}` : err);
    return wrong ? say('That code is not right. Check it, or ask for a new one.', 400) : say('We could not check the code. Try again.', 502);
  }
  // Only the number the code was for: a newer request in another tab must not be confirmed by it.
  const { data: done, error } = await service.from('own_numbers').update({ status: 'verified', verified_at: new Date().toISOString() })
    .eq('user_id', user.id).eq('phone_number', row.phone_number).eq('status', 'pending').select('phone_number').maybeSingle();
  if (error || !done) return error?.code === '23505' ? say(TAKEN, 409) : say('Something went wrong. Ask for a new code.', 500);
  return NextResponse.json({ number: done.phone_number });
}

export async function DELETE() {
  const { user, service } = await signedIn();
  if (!user) return say('Unauthorized', 401);
  if (!service) return say('Not available right now.', 503);
  const { data: row, error } = await service.from('own_numbers').delete().eq('user_id', user.id).select('phone_number, status').maybeSingle();
  if (error) return say('We could not remove the number. Try again.', 500);
  if (row?.status === 'verified') {
    await telephonyRequest(`/verified_numbers/${encodeURIComponent(row.phone_number)}`, { method: 'DELETE' })
      .catch((err) => console.error('[own-number] still confirmed at the voice service:', err instanceof Error ? err.message : err));
  }
  return NextResponse.json({ ok: true });
}
