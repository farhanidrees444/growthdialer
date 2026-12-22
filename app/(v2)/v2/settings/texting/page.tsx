'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { Card, LoadError, PageHeader } from '@/components/v2/ui';
import {
  EMPTY_BUSINESS, EMPTY_USE_CASE, ENTITY_TYPES, INDUSTRIES, USE_CASES, type Business, type UseCase,
} from '@/lib/v2/messaging-form';

interface Data {
  available: boolean; status: string; started: boolean; business: Business; useCase: UseCase;
  businessDone: boolean; useCaseDone: boolean; canSubmit: boolean; reason: string | null; submittedAt: string | null;
}

const STATUS: Record<string, { label: string; text: string; color: string }> = {
  draft: { label: 'Not finished', text: 'Fill in both parts below. Nothing is sent until you submit.', color: 'var(--mute)' },
  ready: { label: 'Ready to submit', text: 'Both parts are complete and saved.', color: 'var(--accent)' },
  brand_pending: { label: 'In review: your business', text: 'Your business details are being checked. This usually takes minutes, sometimes a day.', color: 'var(--wait)' },
  brand_failed: { label: 'Business not verified', text: 'Your business details could not be verified. Fix them below and submit again.', color: 'var(--bad)' },
  campaign_pending: { label: 'In review: your use case', text: 'The mobile carriers are reviewing your use case. This can take 5 to 10 business days.', color: 'var(--wait)' },
  approved: { label: 'Approved', text: 'You can send and receive texts on your numbers.', color: 'var(--ok)' },
  rejected: { label: 'Not approved', text: 'The carriers did not approve this use case. Fix it below and submit again.', color: 'var(--bad)' },
};
const LOCKED = new Set(['brand_pending', 'campaign_pending', 'approved']);
const SENDABLE = new Set(['ready', 'brand_failed', 'rejected']);
const FIELD = 'min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-normal disabled:opacity-60';
const AREA = 'w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm font-normal disabled:opacity-60';

function Field({ label, hint, error, children, wide }: { label: string; hint?: string; error?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 text-sm font-semibold ${wide ? 'basis-full' : 'flex-1 basis-56'}`}>
      {label}
      {children}
      {error ? <span role="alert" className="text-[13px] font-normal text-[var(--bad)]">{error}</span>
        : hint ? <span className="text-[13px] font-normal text-[var(--mute)]">{hint}</span> : null}
    </label>
  );
}

export default function MessagingPage() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [business, setBusiness] = useState<Business>(EMPTY_BUSINESS);
  const [useCase, setUseCase] = useState<UseCase>(EMPTY_USE_CASE);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [note, setNote] = useState<{ part: string; ok: boolean; text: string } | null>(null);

  const load = useCallback(async (fill: boolean) => {
    try {
      const res = await fetch('/api/v2/messaging', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as Data;
      setData(json);
      if (fill && json.available) { setBusiness(json.business); setUseCase(json.useCase); }
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { queueMicrotask(() => void load(true)); }, [load]);

  const save = async (part: 'business' | 'useCase', e: React.FormEvent) => {
    e.preventDefault();
    setSaving(part); setNote(null); setProblems({});
    try {
      const res = await fetch('/api/v2/messaging', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ part, business, useCase }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; problems?: Record<string, string> };
      if (!res.ok) {
        setProblems(json.problems ?? {});
        setNote({ part, ok: false, text: json.problems ? 'Some fields need fixing. They are marked in red.' : json.error ?? 'Could not save. Try again.' });
        return;
      }
      setNote({ part, ok: true, text: 'Saved.' });
      void load(false);
    } catch {
      setNote({ part, ok: false, text: 'No connection. Check your internet and try again.' });
    } finally {
      setSaving(null);
    }
  };

  const submit = async () => {
    setSaving('submit'); setNote(null);
    try {
      const res = await fetch('/api/v2/messaging/submit', { method: 'POST', credentials: 'same-origin' });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; reason?: string | null };
      if (!res.ok) setNote({ part: 'submit', ok: false, text: json.error ?? 'Could not send. Try again.' });
      else if (json.ok) setNote({ part: 'submit', ok: true, text: 'Sent for review.' });
      await load(false);
    } catch {
      setNote({ part: 'submit', ok: false, text: 'No connection. Check your internet and try again.' });
    } finally {
      setSaving(null);
    }
  };

  const b = (key: keyof Business) => ({
    value: business[key], disabled: locked,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setBusiness({ ...business, [key]: e.target.value }),
  });
  const u = (key: 'description' | 'optIn' | 'sample1' | 'sample2') => ({
    value: useCase[key], disabled: locked,
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => setUseCase({ ...useCase, [key]: e.target.value }),
  });

  const status = STATUS[data?.status ?? 'draft'] ?? STATUS.draft;
  const locked = LOCKED.has(data?.status ?? 'draft');
  const soleProp = business.entityType === 'SOLE_PROPRIETOR';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Texting registration" sub="Register your business once so you can text from your numbers. US carriers require this from every business.">
        <Link href="/v2/settings" className="btn no-underline">Back to Settings</Link>
      </PageHeader>

      {failed && !data && <LoadError retry={() => void load(true)} />}
      {data && !data.available && (
        <Card className="p-5"><div className="text-sm text-[var(--mute)]">Texting registration is opening soon. Calling is not affected.</div></Card>
      )}

      {data?.available && (
        <>
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 basis-64">
                <div className="text-[13px] font-semibold uppercase tracking-wide text-[var(--mute)]">Registration status</div>
                <div className="mt-1 text-lg font-bold" style={{ color: status.color }}>{status.label}</div>
                <div className="mt-1 text-sm text-[var(--mute)]">{status.text}</div>
                {data.reason && <div role="alert" className="mt-2 text-sm text-[var(--bad)]">{data.reason}</div>}
              </div>
              <ol className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-sm">
                {[['Your business', data.businessDone], ['Your use case', data.useCaseDone], ['Review', data.status === 'approved']].map(([label, done], i) => (
                  <li key={label as string} className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold" style={done ? { background: 'var(--ok)', color: '#fff' } : { background: 'var(--line)', color: 'var(--mute)' }}>
                      {done ? <Check size={14} aria-hidden /> : i + 1}
                    </span>
                    <span className={done ? 'font-semibold' : 'text-[var(--mute)]'}>{label}</span>
                  </li>
                ))}
              </ol>
            </div>
            {SENDABLE.has(data.status) && data.businessDone && data.useCaseDone && (data.canSubmit ? (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-4 py-3 text-sm">
                <span className="min-w-0 flex-1 basis-64">Check both parts below, then send them to the carriers. You cannot edit while it is in review.</span>
                <button type="button" className="btn btn-primary" disabled={saving !== null} onClick={() => void submit()}>{saving === 'submit' ? 'Sending…' : 'Submit for review'}</button>
              </div>
            ) : (
              <div className="mt-4 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-4 py-3 text-sm">
                Your details are saved. Submitting for review opens soon; we will let you know here. You do not need to enter anything again.
              </div>
            ))}
            {note?.part === 'submit' && <div role={note.ok ? 'status' : 'alert'} className="mt-2 text-[13px]" style={{ color: note.ok ? 'var(--ok)' : 'var(--bad)' }}>{note.text}</div>}
          </Card>

          <Card className="p-5" delay={0.05}>
            <h2 className="m-0 text-base font-semibold">1. Your business</h2>
            <div className="mt-1 text-[13px] text-[var(--mute)]">These must match your official records exactly. A mismatch is the most common reason for rejection.</div>
            <form onSubmit={(e) => void save('business', e)} className="mt-4 flex flex-wrap gap-4">
              <Field label="Business type">
                <select {...b('entityType')} className={FIELD}>{ENTITY_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </Field>
              <Field label="Industry">
                <select {...b('industry')} className={FIELD}>{INDUSTRIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </Field>
              <Field label="Legal business name" hint="As on your IRS letter (CP 575) or tax return." error={problems.legalName}><input {...b('legalName')} className={FIELD} autoComplete="organization" /></Field>
              <Field label="Brand name" hint="The name your customers know." error={problems.brandName}><input {...b('brandName')} className={FIELD} /></Field>
              {!soleProp && <Field label="EIN" hint="9 digits. Your federal tax ID." error={problems.ein}><input {...b('ein')} className={`${FIELD} num`} inputMode="numeric" placeholder="12-3456789" /></Field>}
              <Field label="Website" error={problems.website}><input {...b('website')} className={FIELD} inputMode="url" placeholder="https://" /></Field>
              <Field label="Business phone" error={problems.phone}><input {...b('phone')} className={`${FIELD} num`} inputMode="tel" placeholder="+1 415 555 0100" /></Field>
              <Field label="Business email" error={problems.email}><input {...b('email')} className={FIELD} inputMode="email" autoComplete="email" /></Field>
              <Field label="Street address" error={problems.street} wide><input {...b('street')} className={FIELD} autoComplete="street-address" /></Field>
              <Field label="City" error={problems.city}><input {...b('city')} className={FIELD} /></Field>
              <Field label="State" error={problems.state}><input {...b('state')} className={FIELD} maxLength={2} placeholder="CA" /></Field>
              <Field label="ZIP code" error={problems.postalCode}><input {...b('postalCode')} className={`${FIELD} num`} inputMode="numeric" /></Field>
              {soleProp && <div className="basis-full text-[13px] text-[var(--mute)]">A sole proprietor can register one number and has lower daily limits. If you have an EIN, choose a company type instead.</div>}
              <div className="flex basis-full flex-wrap items-center gap-3">
                <button type="submit" className="btn btn-primary" disabled={locked || saving !== null}>{saving === 'business' ? 'Saving…' : 'Save business details'}</button>
                {note?.part === 'business' && <span role={note.ok ? 'status' : 'alert'} className="text-[13px]" style={{ color: note.ok ? 'var(--ok)' : 'var(--bad)' }}>{note.text}</span>}
              </div>
            </form>
          </Card>

          <Card className="p-5" delay={0.1}>
            <h2 className="m-0 text-base font-semibold">2. Your use case</h2>
            <div className="mt-1 text-[13px] text-[var(--mute)]">Carriers read this to decide. Be specific and use real examples.</div>
            <form onSubmit={(e) => void save('useCase', e)} className="mt-4 flex flex-wrap gap-4">
              <fieldset className="m-0 flex basis-full flex-col gap-2 border-0 p-0" disabled={locked}>
                <legend className="mb-1 p-0 text-sm font-semibold">What will you text about?</legend>
                {USE_CASES.map(([value, label, hint]) => (
                  <label key={value} className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-sm ${useCase.useCase === value ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--line)] bg-white'}`}>
                    <input type="radio" name="use-case" className="mt-1" checked={useCase.useCase === value} onChange={() => setUseCase({ ...useCase, useCase: value })} />
                    <span><span className="block font-semibold">{label}</span><span className="block text-[13px] text-[var(--mute)]">{hint}</span></span>
                  </label>
                ))}
              </fieldset>
              <Field label="Who do you text, and why?" hint="Example: We text business owners we spoke to on a call, to confirm the meeting time and send the details they asked for." error={problems.description} wide>
                <textarea {...u('description')} rows={3} className={AREA} />
              </Field>
              <Field label="How do people agree to get your texts?" hint="Example: During the call we ask if we may text the details. We only text people who say yes. They can reply STOP at any time." error={problems.optIn} wide>
                <textarea {...u('optIn')} rows={3} className={AREA} />
              </Field>
              <Field label="Example message 1" hint="Include your business name. Example: Hi Sam, this is Ana from Northwind. Confirming our call tomorrow at 3 PM. Reply STOP to opt out." error={problems.sample1} wide>
                <textarea {...u('sample1')} rows={2} className={AREA} />
              </Field>
              <Field label="Example message 2" error={problems.sample2} wide>
                <textarea {...u('sample2')} rows={2} className={AREA} />
              </Field>
              <div className="flex basis-full flex-wrap gap-x-6 gap-y-2 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" disabled={locked} checked={useCase.hasLinks} onChange={(e) => setUseCase({ ...useCase, hasLinks: e.target.checked })} className="h-4 w-4" />My texts can include a link</label>
                <label className="flex items-center gap-2"><input type="checkbox" disabled={locked} checked={useCase.hasPhone} onChange={(e) => setUseCase({ ...useCase, hasPhone: e.target.checked })} className="h-4 w-4" />My texts can include a phone number</label>
              </div>
              <div className="flex basis-full flex-wrap items-center gap-3">
                <button type="submit" className="btn btn-primary" disabled={locked || saving !== null}>{saving === 'useCase' ? 'Saving…' : 'Save use case'}</button>
                {note?.part === 'useCase' && <span role={note.ok ? 'status' : 'alert'} className="text-[13px]" style={{ color: note.ok ? 'var(--ok)' : 'var(--bad)' }}>{note.text}</span>}
              </div>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
