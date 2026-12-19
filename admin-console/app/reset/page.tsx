import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '@/components/auth/frame';
import { ResetWithTokenForm } from '@/components/auth/forms';
import { Notice } from '@/components/ui';

export const metadata: Metadata = { title: 'Set a new password' };

/** Landing page of the emailed reset link. The token is verified when the form is submitted. */
export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const raw = (await searchParams).token;
  const token = typeof raw === 'string' && raw.length < 4096 ? raw : null;
  return (
    <AuthFrame
      title="Set a new password"
      footer={
        <Link href="/" className="hover:text-muted">
          Back to sign in
        </Link>
      }
    >
      {token ? <ResetWithTokenForm token={token} /> : <Notice tone="bad">This link is incomplete. Request a new one.</Notice>}
    </AuthFrame>
  );
}
