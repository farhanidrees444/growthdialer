import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '@/components/auth/frame';
import { RecoverFlows } from '@/components/auth/forms';
import { env } from '@/lib/env';

export const metadata: Metadata = { title: 'Recover access' };

export default function RecoverPage() {
  return (
    <AuthFrame
      title="Recover access"
      subtitle="Every option needs two things you have, so a single leak is not enough."
      footer={
        <Link href="/" className="hover:text-muted">
          Back to sign in
        </Link>
      }
    >
      <RecoverFlows emailEnabled={Boolean(env.resendKey())} />
    </AuthFrame>
  );
}
