'use client';

import { useActionState } from 'react';
import { changePassword, regenerateRecoveryCodes, type AuthFormState } from '@/lib/auth/actions';
import { Field, FormMessage, RecoveryCodes, Submit } from '@/components/auth/fields';

const INITIAL: AuthFormState = {};

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePassword, INITIAL);
  return (
    <form action={action} className="space-y-3">
      <Field label="Current password" name="current" type="password" autoComplete="current-password" />
      <Field label="New password" name="password" type="password" autoComplete="new-password" hint="At least 12 characters; mix three character types." />
      <Field label="Repeat new password" name="confirm" type="password" autoComplete="new-password" />
      <Field label="Authenticator code" name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" maxLength={7} />
      <FormMessage error={state.error} notice={state.notice} />
      <Submit>Change password</Submit>
    </form>
  );
}

export function RegenerateCodesForm() {
  const [state, action] = useActionState(regenerateRecoveryCodes, INITIAL);
  if (state.step === 'codes' && state.codes) {
    return (
      <div className="space-y-3">
        <FormMessage notice={state.notice} />
        <RecoveryCodes codes={state.codes} />
      </div>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <p className="text-[12.5px] text-muted">Creates 10 new codes and invalidates every old one.</p>
      <Field label="Authenticator code" name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" maxLength={7} />
      <FormMessage error={state.error} />
      <Submit>Generate new recovery codes</Submit>
    </form>
  );
}
