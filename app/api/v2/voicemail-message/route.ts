import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { hasCallTools } from '@/lib/v2/plan-server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';

const BUCKET = 'voicemail-recordings';
const MAX_BYTES = 1_600_000; // 45 seconds of 16 kHz mono audio, with room to spare
const missing = (code?: string) => code === '42P01' || code === 'PGRST205';

async function signedIn(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { fail: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) } as const;
  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return { fail: access } as const;
  return { supabase, userId: user.id } as const;
}

/** The message left on answering machines, if one is recorded. */
export async function GET(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  if (!(await hasCallTools(ctx.supabase, ctx.userId))) return NextResponse.json({ available: true, message: null });
  const { data, error } = await ctx.supabase
    .from('voicemails').select('id, audio_url, duration_seconds, drop_count, created_at')
    .eq('user_id', ctx.userId).order('created_at', { ascending: true }).limit(1).maybeSingle();
  if (error) {
    if (missing(error.code)) return NextResponse.json({ available: false });
    console.error('[v2/voicemail-message] load failed:', error.message);
    return NextResponse.json({ error: 'Could not load your voicemail message' }, { status: 500 });
  }
  if (!data) return NextResponse.json({ available: true, message: null });
  const path = data.audio_url as string;
  let playUrl: string | null = /^https?:\/\//.test(path) ? path : null;
  if (!playUrl) {
    const { data: signed } = await ctx.supabase.storage.from(BUCKET).createSignedUrl(path, 600);
    playUrl = signed?.signedUrl ?? null;
  }
  return NextResponse.json({ available: true, message: { seconds: data.duration_seconds as number, used: (data.drop_count as number) ?? 0, playUrl } });
}

/** Save a new message (a WAV recording). It replaces the old one. */
export async function POST(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  if (!(await hasCallTools(ctx.supabase, ctx.userId))) return NextResponse.json({ error: 'A voicemail message comes with a plan.' }, { status: 403 });
  const seconds = Math.round(Number(new URL(request.url).searchParams.get('seconds') ?? 0));
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length < 2000 || seconds < 2) return NextResponse.json({ error: 'The recording is too short. Record at least a few seconds.' }, { status: 400 });
  if (bytes.length > MAX_BYTES || seconds > 45) return NextResponse.json({ error: 'Keep the message under 45 seconds.' }, { status: 400 });
  if (bytes.subarray(0, 4).toString('ascii') !== 'RIFF' || bytes.subarray(8, 12).toString('ascii') !== 'WAVE') {
    return NextResponse.json({ error: 'That recording could not be read. Record it again.' }, { status: 400 });
  }

  const path = `${ctx.userId}/message-${Date.now()}.wav`;
  const { error: upErr } = await ctx.supabase.storage.from(BUCKET).upload(path, bytes, { contentType: 'audio/wav', upsert: false });
  if (upErr) {
    console.error('[v2/voicemail-message] upload failed:', upErr.message);
    return NextResponse.json({ error: 'The recording could not be saved. Try again.' }, { status: 500 });
  }
  const { data: old } = await ctx.supabase.from('voicemails').select('id, audio_url').eq('user_id', ctx.userId);
  const { error: insErr } = await ctx.supabase.from('voicemails').insert({
    user_id: ctx.userId, name: 'Voicemail message', audio_url: path, duration_seconds: seconds, file_size_bytes: bytes.length, is_default: true,
  });
  if (insErr) {
    console.error('[v2/voicemail-message] save failed:', insErr.message);
    await ctx.supabase.storage.from(BUCKET).remove([path]);
    return NextResponse.json({ error: 'The recording could not be saved. Try again.' }, { status: 500 });
  }
  for (const row of old ?? []) {
    await ctx.supabase.from('voicemails').delete().eq('id', row.id as string).eq('user_id', ctx.userId);
    const oldPath = row.audio_url as string;
    if (oldPath && !/^https?:\/\//.test(oldPath)) await ctx.supabase.storage.from(BUCKET).remove([oldPath]);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  const { data: rows } = await ctx.supabase.from('voicemails').select('id, audio_url').eq('user_id', ctx.userId);
  for (const row of rows ?? []) {
    await ctx.supabase.from('voicemails').delete().eq('id', row.id as string).eq('user_id', ctx.userId);
    const path = row.audio_url as string;
    if (path && !/^https?:\/\//.test(path)) await ctx.supabase.storage.from(BUCKET).remove([path]);
  }
  return NextResponse.json({ ok: true });
}
