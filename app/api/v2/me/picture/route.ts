import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { PICTURE_BUCKET } from '@/lib/v2/person';

/** The browser sends a small square, so anything bigger is not one of ours. */
const MAX_BYTES = 400_000;
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;

/** What the file really is, from its first bytes. The name and type it claims are not trusted. */
function kindOf(b: Buffer): keyof typeof TYPES | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

async function who() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { user, service: createServiceClient() };
}

type Service = NonNullable<ReturnType<typeof createServiceClient>>;
async function clearOld(service: Service, userId: string, keep?: string): Promise<void> {
  const { data } = await service.storage.from(PICTURE_BUCKET).list(userId, { limit: 50 });
  const old = (data ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await service.storage.from(PICTURE_BUCKET).remove(old);
}

/** Save a new picture. Answers with its address; the browser then puts it on the account. */
export async function POST(request: NextRequest) {
  const { user, service } = await who();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!service) return NextResponse.json({ error: 'Pictures cannot be saved right now. Try again later.' }, { status: 503 });
  const bytes = Buffer.from(await request.arrayBuffer());
  const kind = kindOf(bytes);
  if (!kind || bytes.length > MAX_BYTES) return NextResponse.json({ error: 'Choose a JPG, PNG or WebP picture.' }, { status: 400 });

  const path = `${user.id}/${crypto.randomUUID()}.${kind}`;
  const put = () => service.storage.from(PICTURE_BUCKET).upload(path, bytes, { contentType: TYPES[kind], cacheControl: '31536000', upsert: false });
  let { error } = await put();
  if (error && /bucket not found/i.test(error.message)) {
    // The first picture anyone saves makes the place where pictures are kept.
    const made = await service.storage.createBucket(PICTURE_BUCKET, { public: true, fileSizeLimit: MAX_BYTES, allowedMimeTypes: Object.values(TYPES) });
    if (made.error && !/already exists/i.test(made.error.message)) console.error('[v2/me/picture] no place to keep pictures:', made.error.message);
    ({ error } = await put());
  }
  if (error) {
    console.error('[v2/me/picture] not saved:', error.message);
    return NextResponse.json({ error: 'We could not save your picture. Try again.' }, { status: 500 });
  }
  await clearOld(service, user.id, path).catch(() => undefined);
  return NextResponse.json({ url: service.storage.from(PICTURE_BUCKET).getPublicUrl(path).data.publicUrl });
}

/** Take the saved picture away. */
export async function DELETE() {
  const { user, service } = await who();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (service) await clearOld(service, user.id).catch((err) => console.error('[v2/me/picture] not removed:', err));
  return NextResponse.json({ ok: true });
}
