import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { countryFacts } from '@/lib/v2/country-facts';

/** What getting a phone number in one country costs, offers and asks for. Read-only. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const limited = await enforceRateLimit(request, 'numberSearch', user.id);
  if (limited) return limited;

  const country = (new URL(request.url).searchParams.get('country') ?? '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return NextResponse.json({ error: 'Pick a country.' }, { status: 400 });
  const facts = await countryFacts(country);
  if (!facts) return NextResponse.json({ error: 'We could not look up that country. Try again.' }, { status: 502 });
  return NextResponse.json(facts);
}
