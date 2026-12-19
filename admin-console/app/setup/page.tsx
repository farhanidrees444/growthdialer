import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AuthFrame } from '@/components/auth/frame';
import { SetupFlow } from '@/components/auth/forms';
import { hasSetupEmailProof, setupAvailability } from '@/lib/auth/actions';
import { env } from '@/lib/env';
import { getSession } from '@/lib/auth/session';
import { Notice } from '@/components/ui';

export const metadata: Metadata = { title: 'First-run setup' };

/**
 * One-time setup. Exists only while no credentials row exists; after setup it
 * is a 404 forever. Unlocked by the link emailed to ADMIN_EMAIL (or ADMIN_SETUP_TOKEN).
 */
export default async function SetupPage() {
  const avail = await setupAvailability();
  // Right after the last step the row exists and the founder is signed in;
  // keep rendering the same tree so the one-time recovery codes stay on screen.
  const justFinished = avail === 'closed' && (await getSession()) != null;
  if ((avail === 'closed' && !justFinished)) notFound();
  const verified = avail === 'open' ? await hasSetupEmailProof() : false;
  const tokenEnabled = Boolean(env.setupToken());
  return (
    <AuthFrame title="Set up the console" subtitle="Runs once. Password, authenticator, recovery codes.">
      {avail === 'open' || justFinished ? (
        <SetupFlow closed={justFinished} verified={verified} tokenEnabled={tokenEnabled} />
      ) : avail === 'not_configured' ? (
        <Notice tone="bad">Connect the database (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY) to this project first.</Notice>
      ) : avail === 'missing_table' ? (
        <Notice tone="bad">Run migration 20261219230000_admin_console_auth.sql in Supabase first.</Notice>
      ) : (
        <Notice tone="bad">Could not reach the database. Reload to try again.</Notice>
      )}
    </AuthFrame>
  );
}
