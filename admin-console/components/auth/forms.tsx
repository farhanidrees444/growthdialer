'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { cn } from '@/lib/cn';
import { btn } from '@/components/ui';
import {
  recoverPassword,
  requestResetEmail,
  resetAuthenticatorConfirm,
  resetAuthenticatorStart,
  resetWithToken,
  sendSetupEmail,
  setupConfirm,
  setupStart,
  signIn,
  type AuthFormState,
} from '@/lib/auth/actions';
import { Field, FormMessage, RecoveryCodes, Submit, TotpEnroll } from '@/components/auth/fields';

const INITIAL: AuthFormState = {};

export function SignInForm() {
  const [state, action] = useActionState(signIn, INITIAL);
  return (
    <form action={action} className="space-y-4">
      <Field label="Email" name="email" type="email" autoComplete="username" autoFocus />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
      <Field
        label="Authenticator code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000000"
        maxLength={7}
      />
      <FormMessage error={state.error} notice={state.notice} />
      <Submit>Sign in</Submit>
    </form>
  );
}

export function SetupFlow({
  closed = false,
  verified = false,
  tokenEnabled = false,
}: {
  closed?: boolean;
  verified?: boolean;
  tokenEnabled?: boolean;
}) {
  const [start, startAction] = useActionState(setupStart, INITIAL);
  const [mail, mailAction] = useActionState(sendSetupEmail, INITIAL);
  const [confirm, confirmAction] = useActionState(setupConfirm, INITIAL);

  if (confirm.step === 'codes' && confirm.codes) {
    return (
      <div className="space-y-4">
        <p className="text-[13px] text-muted">
          <span className="font-medium text-fg">Setup complete.</span> These 10 recovery codes each work once. Use one with your
          authenticator to reset the password, or with your password to replace a lost authenticator.
        </p>
        <RecoveryCodes codes={confirm.codes} />
        <Link href="/overview" className={cn(btn.base, btn.primary, 'h-10 w-full')}>
          I saved them. Open the console
        </Link>
      </div>
    );
  }

  if (closed) {
    return (
      <div className="space-y-4">
        <p className="text-[13px] text-muted">Setup is already complete.</p>
        <Link href="/overview" className={cn(btn.base, btn.primary, 'h-10 w-full')}>
          Open the console
        </Link>
      </div>
    );
  }

  if (start.step === 'scan' && start.qr && start.manualSecret) {
    return (
      <form action={confirmAction} className="space-y-4">
        <p className="text-[13px] text-muted">
          <span className="font-medium text-fg">Step 2 of 3.</span> Scan with Google Authenticator, 1Password, Authy or similar,
          then enter the 6-digit code.
        </p>
        <TotpEnroll qr={start.qr} secret={start.manualSecret} />
        <Field label="Code from the app" name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" maxLength={7} autoFocus />
        <FormMessage error={confirm.error} />
        <Submit>Confirm and finish</Submit>
      </form>
    );
  }

  if (!verified && !tokenEnabled) {
    return (
      <form action={mailAction} className="space-y-4">
        <p className="text-[13px] text-muted">
          <span className="font-medium text-fg">First, prove it is you.</span> Sign in with the Google account of the console email,
          or get a one-time link by email. Either brings you back here to choose your password.
        </p>
        <a href="/setup/google" className={cn(btn.base, btn.primary, 'h-10 w-full')}>
          Continue with Google
        </a>
        <p className="text-center text-[12px] text-muted">or</p>
        <FormMessage error={mail.error} notice={mail.notice} />
        <Submit>Email me the setup link</Submit>
      </form>
    );
  }

  return (
    <form action={startAction} className="space-y-4">
      <p className="text-[13px] text-muted">
        <span className="font-medium text-fg">Step 1 of 3.</span>{' '}
        {verified ? 'Email confirmed. Choose the password for the console.' : 'Enter the one-time setup token and choose the password for the console.'}
      </p>
      {verified ? null : <Field label="Setup token" name="token" type="password" autoComplete="off" />}
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint="At least 12 characters; mix three of lowercase, uppercase, digits, symbols."
      />
      <Field label="Repeat password" name="confirm" type="password" autoComplete="new-password" />
      <FormMessage error={start.error} />
      <Submit>Continue</Submit>
    </form>
  );
}

type RecoverTab = 'password' | 'authenticator' | 'email';

export function RecoverFlows({ emailEnabled }: { emailEnabled: boolean }) {
  const [tab, setTab] = useState<RecoverTab>('password');
  const tabs: { key: RecoverTab; label: string }[] = [
    { key: 'password', label: 'Forgot password' },
    { key: 'authenticator', label: 'Lost authenticator' },
    ...(emailEnabled ? [{ key: 'email' as const, label: 'Email link' }] : []),
  ];
  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Recovery options" className="grid gap-1 rounded-lg border border-line bg-sunken p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'h-8 rounded-md text-[12.5px] font-medium transition-colors',
              tab === t.key ? 'bg-raised text-fg shadow-panel' : 'text-subtle hover:text-muted',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'password' && <RecoverPasswordForm />}
      {tab === 'authenticator' && <ResetAuthenticatorFlow />}
      {tab === 'email' && emailEnabled && <EmailLinkForm />}
    </div>
  );
}

function RecoverPasswordForm() {
  const [state, action] = useActionState(recoverPassword, INITIAL);
  return (
    <form action={action} className="space-y-4">
      <p className="text-[12.5px] text-muted">Use one recovery code plus a code from your authenticator to set a new password.</p>
      <Field label="Email" name="email" type="email" autoComplete="username" />
      <Field label="Recovery code" name="recovery" placeholder="XXXXX-XXXXX" autoComplete="off" maxLength={16} />
      <Field label="Authenticator code" name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" maxLength={7} />
      <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 12 characters." />
      <Field label="Repeat new password" name="confirm" type="password" autoComplete="new-password" />
      <FormMessage error={state.error} notice={state.notice} />
      <Submit>Reset password</Submit>
    </form>
  );
}

function ResetAuthenticatorFlow() {
  const [start, startAction] = useActionState(resetAuthenticatorStart, INITIAL);
  const [confirm, confirmAction] = useActionState(resetAuthenticatorConfirm, INITIAL);
  if (confirm.step === 'done') {
    return (
      <div className="space-y-4">
        <FormMessage notice={confirm.notice} />
        <Link href="/overview" className={cn(btn.base, btn.primary, 'h-10 w-full')}>
          Open the console
        </Link>
      </div>
    );
  }
  if (closed) {
    return (
      <div className="space-y-4">
        <p className="text-[13px] text-muted">Setup is already complete.</p>
        <Link href="/overview" className={cn(btn.base, btn.primary, 'h-10 w-full')}>
          Open the console
        </Link>
      </div>
    );
  }

  if (start.step === 'scan' && start.qr && start.manualSecret) {
    return (
      <form action={confirmAction} className="space-y-4">
        <FormMessage notice={start.notice} />
        <p className="text-[12.5px] text-muted">Scan the new key, then enter its code. The old authenticator stops working.</p>
        <TotpEnroll qr={start.qr} secret={start.manualSecret} />
        <Field label="Code from the new app entry" name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" maxLength={7} autoFocus />
        <FormMessage error={confirm.error} />
        <Submit>Confirm new authenticator</Submit>
      </form>
    );
  }
  return (
    <form action={startAction} className="space-y-4">
      <p className="text-[12.5px] text-muted">Use your password plus one recovery code to enroll a new authenticator.</p>
      <Field label="Email" name="email" type="email" autoComplete="username" />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
      <Field label="Recovery code" name="recovery" placeholder="XXXXX-XXXXX" autoComplete="off" maxLength={16} />
      <FormMessage error={start.error} />
      <Submit>Continue</Submit>
    </form>
  );
}

function EmailLinkForm() {
  const [state, action] = useActionState(requestResetEmail, INITIAL);
  return (
    <form action={action} className="space-y-4">
      <p className="text-[12.5px] text-muted">
        We email a single-use link (30 minutes) to the console address. You still need your authenticator to sign in afterwards.
      </p>
      <Field label="Email" name="email" type="email" autoComplete="username" />
      <FormMessage error={state.error} notice={state.notice} />
      <Submit>Email me a reset link</Submit>
    </form>
  );
}

export function ResetWithTokenForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetWithToken, INITIAL);
  if (state.step === 'done') {
    return (
      <div className="space-y-4">
        <FormMessage notice={state.notice} />
        <Link href="/" className={cn(btn.base, btn.primary, 'h-10 w-full')}>
          Go to sign in
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 12 characters." autoFocus />
      <Field label="Repeat new password" name="confirm" type="password" autoComplete="new-password" />
      <FormMessage error={state.error} />
      <Submit>Set new password</Submit>
    </form>
  );
}
