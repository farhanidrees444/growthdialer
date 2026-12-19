import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthFrame } from '@/components/auth/frame';
import { SignInForm } from '@/components/auth/forms';
import { authConfigProblems } from '@/lib/env';
import { Notice } from '@/components/ui';

export const metadata: Metadata = { title: 'Sign in' };

export default function SignInPage() {
  const missing = authConfigProblems();
  return (
    <AuthFrame
      title="Sign in"
      subtitle="Private console. Password and authenticator required."
      footer={
        <Link href="/recover" className="hover:text-muted">
          Forgot password or lost authenticator?
        </Link>
      }
    >
      {missing.length > 0 ? (
        <Notice tone="bad">Console is not configured yet. Missing env: {missing.join(', ')}.</Notice>
      ) : (
        <SignInForm />
      )}
    </AuthFrame>
  );
}
