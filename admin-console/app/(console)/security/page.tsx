import type { Metadata } from 'next';
import { requireSession } from '@/lib/auth/session';
import { readAuthRow } from '@/lib/auth/store';
import { signOut } from '@/lib/auth/actions';
import { env } from '@/lib/env';
import { dateTime } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Badge, btn, Notice, PageHeader, Panel } from '@/components/ui';
import { ChangePasswordForm, RegenerateCodesForm } from '@/components/auth/security-forms';

export const metadata: Metadata = { title: 'Security' };

export default async function SecurityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const res = await readAuthRow();
  const row = res.ok ? res.row : null;
  const left = row?.recovery_code_hashes.length ?? null;
  const notice = sp.notice === 'password-reset' ? 'Password reset with a recovery code.' : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Founder"
        title="Security"
        description="Founder-only access: password + authenticator, 12-hour sessions, lock for 15 minutes after 5 failed attempts."
      />
      {notice && <Notice tone="ok">{notice} {left != null && `${left} recovery codes left.`}</Notice>}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Panel title="Signed in as">
          <p className="truncate text-[14px] text-fg">{session.email}</p>
          <p className="mt-1 text-[12px] text-subtle">Session ends {dateTime(session.expiresAt)}</p>
          <form action={signOut} className="mt-3">
            <button type="submit" className={cn(btn.base, btn.secondary)}>
              Sign out
            </button>
          </form>
        </Panel>
        <Panel title="Recovery codes">
          <p className="font-display text-[28px] font-semibold leading-none tnum">{left ?? '—'}</p>
          <p className="mt-1.5 text-[12px] text-subtle">of 10 left</p>
          {left != null && left <= 3 && (
            <div className="mt-3">
              <Badge tone="warn">Generate new codes soon</Badge>
            </div>
          )}
        </Panel>
        <Panel title="Recovery by email">
          <Badge tone={env.resendKey() ? 'ok' : 'neutral'}>{env.resendKey() ? 'Enabled' : 'Off'}</Badge>
          <p className="mt-2 text-[12px] text-subtle">
            {env.resendKey() ? 'Single-use 30-minute links go to the console email only.' : 'Set RESEND_API_KEY to allow emailed reset links.'}
          </p>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Change password" description="Signs out every other session.">
          <ChangePasswordForm />
        </Panel>
        <Panel title="Recovery codes" description="Store them in your password manager.">
          <RegenerateCodesForm />
        </Panel>
      </div>
      {row && <p className="text-[11.5px] text-subtle">Credentials last changed {dateTime(row.updated_at)}.</p>}
    </div>
  );
}
