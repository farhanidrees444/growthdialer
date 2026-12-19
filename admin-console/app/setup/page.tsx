import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AuthFrame } from '@/components/auth/frame';
import { SetupFlow } from '@/components/auth/forms';
import { setupAvailability } from '@/lib/auth/actions';
import { getSession } from '@/lib/auth/session';
import { Notice } from '@/components/ui';

export const metadata: Metadata = { title: 'First-run setup' };

/**
 * One-time setup. Exists only while ADMIN_SETUP_TOKEN is set and no
 * credentials row exists; after setup it is a 404 forever.
 */
export default async function SetupPage() {
  const avail = await setupAvailability();
  // Right after the last step the row exists and the founder is signed in;
  // keep rendering the same tree so the one-time recovery codes stay on screen.
  const justFinished = avail === 'closed' && (await getSession()) != null;
  if ((avail === 'closed' && !justFinished) || avail === 'no_token') notFound();
  return (
    <AuthFrame title="Set up the console" subtitle="Runs once. Password, authenticator, recovery codes.">
      {avail === 'open' || justFinished ? (
        <SetupFlow closed={justFinished} />
      ) : avail === 'not_configured' ? (
        <Notice tone="bad">Set ADMIN_SESSION_SECRET, ADMIN_ENCRYPTION_KEY, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.</Notice>
      ) : avail === 'missing_table' ? (
        <Notice tone="bad">Run migration 20261219230000_admin_console_auth.sql in Supabase first.</Notice>
      ) : (
        <Notice tone="bad">Could not reach the database. Reload to try again.</Notice>
      )}
    </AuthFrame>
  );
}
