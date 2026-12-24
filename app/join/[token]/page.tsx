import type { Metadata } from 'next';
import Link from 'next/link';
import { BrandMarkSvg, BrandWordmarkSvg } from '@/components/ui/brand-logo';
import { JoinButton } from '@/app/join/[token]/join-button';
import { Pic } from '@/components/v2/pic';
import { createClient } from '@/lib/supabase/server';
import { readInvitation } from '@/lib/v2/join-server';
import { JOIN_WORDS } from '@/lib/v2/team';
import '@/app/(v2)/v2/v2.css';

export const metadata: Metadata = { title: { absolute: 'Join a team | GrowthDialer' }, robots: { index: false, follow: false }, referrer: 'no-referrer' };
export const dynamic = 'force-dynamic';

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const invitation = await readInvitation(token, user);
  const next = encodeURIComponent(`/join/${token}`);
  const problem = invitation ? invitation.problem : 'gone';
  return (
    <main className="v2 join">
      <span className="flex items-center gap-2.5"><BrandMarkSvg style={{ width: 30, height: 30 }} /><BrandWordmarkSvg className="h-[16px]" tone="onLight" /><span className="sr-only">GrowthDialer</span></span>
      <section className="join-card">
        <Pic name="team" width={170} />
        {!invitation || problem ? (
          <>
            <h1>{problem === 'other_email' ? 'Use the other email address' : 'You cannot join with this link'}</h1>
            <p>{JOIN_WORDS[problem ?? 'gone']}{problem === 'other_email' && user ? ` You are signed in as ${user.email}.` : ''}</p>
            <div className="join-acts">{problem === 'other_email' ? <JoinButton token={token} signOut /> : <Link href={user ? '/v2' : '/login'} className="btn btn-lg no-underline">{user ? 'Go to your account' : 'Sign in'}</Link>}</div>
          </>
        ) : (
          <>
            <h1>{invitation.owner} invited you to their team</h1>
            <p>You join as a {invitation.role === 'manager' ? 'manager. You also hear and read the calls of everyone in the team.' : 'rep, with your own list of people to call.'}</p>
            <ul><li>From now on, the owner and managers can see and hear the calls you make here.</li><li>Calls you made before you joined stay private.</li></ul>
            <div className="join-acts">
              {user ? <JoinButton token={token} /> : (
                <>
                  <Link href={`/signup?next=${next}`} className="btn btn-lg btn-primary no-underline">Create your account</Link>
                  <Link href={`/login?next=${next}`} className="btn btn-lg no-underline">I have an account</Link>
                  <p className="mute" style={{ margin: 0, fontSize: 13 }}>Use {invitation.email}. The invitation works only with that address.</p>
                </>
              )}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
