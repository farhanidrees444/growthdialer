import { NextResponse } from 'next/server';
import { getPlatformAdmin } from '@/lib/admin/access';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/whoami — lets the user menu decide whether to show the
 * Admin link. Non-admins get a plain 404, like any unknown route.
 */
export async function GET() {
  const admin = await getPlatformAdmin();
  if (!admin) return new NextResponse(null, { status: 404 });
  return NextResponse.json({ admin: true }, { headers: { 'Cache-Control': 'private, no-store' } });
}
