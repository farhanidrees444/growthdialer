import type { Metadata } from 'next';
import { AuthFrame } from '@/components/auth/frame';
import { SetupLinkCatcher } from '@/components/auth/setup-link';

export const metadata: Metadata = { title: 'Confirming your email' };

/** Landing page of the emailed setup link; the token arrives in the URL fragment. */
export default function SetupVerifyPage() {
  return (
    <AuthFrame title="Set up the console" subtitle="Checking your setup link.">
      <SetupLinkCatcher />
    </AuthFrame>
  );
}
