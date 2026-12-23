'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Check, Circle, CircleAlert, Copy, Sparkles } from 'lucide-react';
import { LoadError, PageHeader } from '@/components/v2/ui';
import { Select } from '@/components/v2/controls';
import {
  EMPTY_BUSINESS, EMPTY_USE_CASE, ENTITY_TYPES, INDUSTRIES, USE_CASES, draftUseCase, reviewChecks, websiteWording, type Business, type UseCase,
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
const FIELD = 'field w-full';
const AREA = 'field w-full';
const COST = 'Carriers ask a one-time fee and a small monthly fee. Saving this form costs nothing.';
function Field({ label, hint, error, children, wide }: { label: string; hint?: string; error?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1.5 font-medium ${wide ? 'basis-full' : 'flex-1 basis-60'}`}>
      {label}
      {children}
      {error ? <span role="alert" className="text-xs font-normal text-[var(--bad)]">{error}</span>
        : hint ? <span className="text-xs font-normal text-[var(--mute)]">{hint}</span> : null}
    </label>
  );
}

export default function MessagingPage() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [business, setBusiness] = useState<Business>(EMPTY_BUSINESS);
  const [useCase, setUseCase] = useState<UseCase>(EMPTY_USE_CASE);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [step, setStep] = useState<'business' | 'useCase'>('business');
  const [saving, setSaving] = useState<string | null>(null);
  const [note, setNote] = useState<{ part: string; ok: boolean; text: string } | null>(null);

  const load = useCallback(async (fill: boolean) => {
    try {
      const res = await fetch('/api/v2/messaging', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as Data;
      setData(json);
      if (fill && json.available) { setBusiness(json.business); setUseCase(json.useCase); if (json.businessDone) setStep('useCase'); }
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
      if (part === 'business') setStep('useCase');
      setNote({ part: part === 'business' ? 'useCase' : part, ok: true, text: part === 'business' ? 'Your business is saved. Now tell the carriers what you text.' : 'Saved.' });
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

  const review = ['brand_pending', 'campaign_pending'].includes(data?.status ?? '');
  const approved = data?.status === 'approved';
  const steps: Array<{ title: string; text: string; state: 'done' | 'now' | 'next'; go?: 'business' | 'useCase' }> = [
    { title: 'Your business', text: data?.businessDone ? 'Saved' : 'Your official details', state: data?.businessDone && step !== 'business' ? 'done' : step === 'business' && !locked ? 'now' : 'done', go: 'business' },
    { title: 'What you text', text: data?.useCaseDone ? 'Saved' : 'Who, why and two examples', state: step === 'useCase' && !locked ? 'now' : data?.useCaseDone ? 'done' : 'next', go: 'useCase' },
    { title: 'Carrier review', text: review ? 'In review now' : '5 to 10 business days', state: approved ? 'done' : review ? 'now' : 'next' },
    { title: 'Start texting', text: 'From your own numbers', state: approved ? 'done' : 'next' },
  ];
  const checks = reviewChecks(business, useCase);
  const wording = websiteWording(business, useCase.useCase);
  // Nothing is flagged until the user has written something: an empty form is not a mistake.
  const begun = Boolean(useCase.sample1.trim() || useCase.sample2.trim() || useCase.optIn.trim());
  const hasName = (business.brandName || business.legalName).trim().length > 1;
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value).then(() => { setCopied(key); window.setTimeout(() => setCopied(null), 1800); }).catch(() => undefined);
  };
  const sample = useCase.sample1.trim() || 'Hi Sam, this is Ana from Northwind. Confirming our call tomorrow at 3 PM. Reply STOP to opt out.';

  return (
    <div className="fit" style={{ overflowY: 'auto' }}>
      <PageHeader title="Texting" sub="" />
      {failed && !data && <div className="py-4"><LoadError retry={() => void load(true)} /></div>}
      {!data && !failed && <div className="flex flex-col gap-5 py-6"><span className="skel" style={{ height: 30, width: 380 }} /><span className="skel" style={{ height: 60 }} /><span className="skel" style={{ height: 320 }} /></div>}
      {data && !data.available && (
        <div className="empty"><h2>Texting opens soon</h2><p>You will register your business here once, then text from your own numbers. Calling is not affected.</p><Link href="/v2/numbers" className="btn no-underline">See your numbers</Link></div>
      )}

      {data?.available && (
        <>
          <div style={{ padding: '24px 0 0' }}>
            <h2 className="h22">{approved ? 'Your business can text' : 'Get your business approved to text'}</h2>
            <p className="mute m-0 mt-1">US carriers ask this of every business, once. You are registered in your own company name.</p>
          </div>
          <ol className="tsteps bleed">
            {steps.map((x, i) => (
              <li key={x.title} data-state={x.state}>
                <span className="n" aria-hidden="true">{x.state === 'done' ? <Check size={15} strokeWidth={2.5} /> : i + 1}</span>
                {x.go ? <button type="button" onClick={() => setStep(x.go!)}><b>{x.title}</b><small>{x.text}</small></button> : <div><b>{x.title}</b><small>{x.text}</small></div>}
              </li>
            ))}
          </ol>
          {(data.reason || data.status !== 'draft') && (
            <div className={`strip bleed ${data.status === 'brand_failed' || data.status === 'rejected' ? 'bad' : ''}`} role="status">
              <span style={{ display: 'block', flex: '1 1 300px' }}><b className="font-semibold">{status.label}.</b> {data.reason ?? (SENDABLE.has(data.status) && !data.canSubmit ? 'Your details are saved. Sending them for review opens soon, and you do not need to enter anything again.' : status.text)}</span>
              {SENDABLE.has(data.status) && data.businessDone && data.useCaseDone && data.canSubmit && <button type="button" className="btn btn-primary" disabled={saving !== null} onClick={() => void submit()}>{saving === 'submit' ? 'Sending…' : 'Send for review'}</button>}
            </div>
          )}
          {note?.part === 'submit' && <div role={note.ok ? 'status' : 'alert'} className="py-2" style={{ color: note.ok ? 'var(--ok)' : 'var(--bad)' }}>{note.text}</div>}

          <div className="with-aside bleed">
            <section>
              {step === 'business' ? (
                <>
                  <p className="mute m-0 mb-5">These must match your official records exactly. A mismatch is the most common reason for a refusal.</p>
                  <form onSubmit={(e) => void save('business', e)} className="flex flex-wrap gap-[18px]">
                    <Field label="Business type">
                      <Select label="Business type" value={business.entityType} disabled={locked} onChange={(v) => setBusiness({ ...business, entityType: v as Business['entityType'] })} options={ENTITY_TYPES.map(([value, label]) => ({ value, label }))} />
                    </Field>
                    <Field label="Industry">
                      <Select label="Industry" value={business.industry} disabled={locked} onChange={(v) => setBusiness({ ...business, industry: v as Business['industry'] })} options={INDUSTRIES.map(([value, label]) => ({ value, label }))} />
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
                      <button type="submit" className="btn btn-lg btn-primary" disabled={locked || saving !== null}>{saving === 'business' ? 'Saving…' : 'Save and continue'}</button>
                      {note?.part === 'business' && <span role={note.ok ? 'status' : 'alert'} className="text-[13px]" style={{ color: note.ok ? 'var(--ok)' : 'var(--bad)' }}>{note.text}</span>}
                    </div>
                  </form>
                </>
              ) : (
                <form onSubmit={(e) => void save('useCase', e)} className="flex flex-wrap gap-[18px]">
                  <fieldset className="m-0 flex basis-full flex-col gap-2 border-0 p-0" disabled={locked}>
                    <legend className="mb-1 p-0 font-medium">What will you text about?</legend>
                    {USE_CASES.map(([value, label, hint]) => (
                      <label key={value} className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-2.5 ${useCase.useCase === value ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--line)] bg-white'}`}>
                        <input type="radio" name="use-case" className="mt-1" checked={useCase.useCase === value} onChange={() => setUseCase({ ...useCase, useCase: value })} />
                        <span><span className="block font-semibold">{label}</span><span className="block text-xs text-[var(--mute)]">{hint}</span></span>
                      </label>
                    ))}
                  </fieldset>
 
                  {!locked && (
                    <div className="flex basis-full flex-wrap items-center gap-3 rounded-lg border border-[var(--line)] px-4 py-3">
                      <span className="min-w-0 flex-1 basis-60"><b className="block font-semibold">Short on time?</b><span className="text-[13px] text-[var(--mute)]">{hasName ? 'We write the four answers below in your business name. You can change every word.' : 'Add your brand name in “Your business” first, then we can write these for you.'}</span></span>
                      <button type="button" className="btn" disabled={!hasName} onClick={() => { setUseCase({ ...useCase, ...draftUseCase(business, useCase.useCase) }); setNote(null); setProblems({}); }}><Sparkles size={15} color="var(--violet)" aria-hidden="true" />Write these for me</button>
                    </div>
                  )}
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
                  <div className="flex basis-full flex-wrap gap-x-6 gap-y-2">
                    <label className="flex items-center gap-2"><input type="checkbox" disabled={locked} checked={useCase.hasLinks} onChange={(e) => setUseCase({ ...useCase, hasLinks: e.target.checked })} />My texts can include a link</label>
                    <label className="flex items-center gap-2"><input type="checkbox" disabled={locked} checked={useCase.hasPhone} onChange={(e) => setUseCase({ ...useCase, hasPhone: e.target.checked })} />My texts can include a phone number</label>
                  </div>
                  <div className="flex basis-full flex-wrap items-center gap-3">
                    <button type="submit" className="btn btn-lg btn-primary" disabled={locked || saving !== null}>{saving === 'useCase' ? 'Saving…' : 'Save'}</button>
                    <button type="button" className="btn btn-lg" onClick={() => setStep('business')}>Back to your business</button>
                    {note?.part === 'useCase' && <span role={note.ok ? 'status' : 'alert'} className="text-[13px]" style={{ color: note.ok ? 'var(--ok)' : 'var(--bad)' }}>{note.text}</span>}
                  </div>
                </form>
              )}
            </section>
            <aside>
              <div><h3 className="h15">How it will look to them</h3><div className="sms"><span className="mute">{business.brandName || 'Your number'}</span><p>{sample}</p></div></div>
              <div>
                <h3 className="h15">Checked before you send</h3>
                <ul className="ticks">
                  {checks.map((c) => (
                    <li key={c.text} style={{ alignItems: 'flex-start' }}>
                      {c.ok ? <Check size={16} color="var(--ok)" strokeWidth={2.25} aria-hidden="true" /> : begun ? <CircleAlert size={16} color="var(--wait)" aria-hidden="true" /> : <Circle size={16} color="var(--line2)" aria-hidden="true" />}
                      <span className={c.ok || begun ? undefined : 'mute'}>{c.text}{!c.ok && begun && c.fix && <small className="mute block">{c.fix}</small>}<span className="sr-only">{c.ok ? ' (done)' : ' (to do)'}</span></span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="h15">Put these two lines on your website</h3>
                <p className="mute m-0 mt-1">Reviewers open your site and look for them. The first goes next to any form that asks for a phone number, the second in your privacy policy.</p>
                {([['consent', 'Next to your form', wording.consent], ['privacy', 'In your privacy policy', wording.privacy]] as const).map(([key, title, value]) => (
                  <div key={key} className="mt-3 rounded-lg border border-[var(--line)] p-3">
                    <div className="mb-1 flex items-center gap-2"><b className="flex-1 text-[13px] font-semibold">{title}</b><button type="button" className="btn btn-sm" onClick={() => copy(key, value)}>{copied === key ? <Check size={14} color="var(--ok)" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}{copied === key ? 'Copied' : 'Copy'}</button></div>
                    <p className="m-0 text-[13px] leading-relaxed">{value}</p>
                  </div>
                ))}
              </div>
              <div><h3 className="h15">What it costs</h3><p className="mute m-0 mt-1">{COST}</p></div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
