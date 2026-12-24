'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { LoadError, PageHeader, ago } from '@/components/v2/ui';
import { useCalls } from '@/components/v2/use-calls';
import { GOODBYE, MAX_BUSINESS, MAX_NOTES, deskName, deskSpent, deskWords, greeting, isDeskMessage, saidSomething, type DeskUse } from '@/lib/v2/receptionist';
import { plansWith } from '@/lib/v2/plan';
import { useInsights } from '@/components/v2/use-insights';
import { Pic } from '@/components/v2/pic';
import { Bot, Check } from 'lucide-react';
import { useFlash } from '@/components/v2/flash';
import { inboxThreads } from '@/lib/v2/inbox-view';

interface Desk { on: boolean; business: string; notes: string; locked?: boolean; use?: DeskUse | null }

export default function ReceptionistPage() {
  const [desk, setDesk] = useState<Desk | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [business, setBusiness] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [kept, flash] = useFlash();
  const { calls } = useCalls(30);
  const { data: month } = useInsights(30);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v2/settings', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      const d = (await res.json()) as { receptionist: Desk | null };
      setDesk(d.receptionist);
      setBusiness(d.receptionist?.business ?? '');
      setNotes(d.receptionist?.notes ?? '');
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  const save = async (on: boolean | null, done: string) => {
    if (!desk || saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/v2/settings', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receptionistBusiness: business, receptionistNotes: notes, ...(on === null ? {} : { receptionistOn: on }) }),
      });
      const body = (await res.json().catch(() => ({}))) as { receptionist?: Desk | null; error?: string };
      if (!res.ok || !body.receptionist) { toast.error(res.status === 400 && body.error ? body.error : 'We could not save this. Try again.'); return; }
      setDesk(body.receptionist);
      if (on === null) flash(); else if (done) toast(done);
    } catch {
      toast.error('We could not save this. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const on = desk?.on === true && !desk.locked;
  const use = desk?.use ?? null, spent = use !== null && deskSpent(use);
  const again = use ? new Date(use.again).toLocaleDateString('en-US', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : '';
  const named = business.trim().length > 0;
  const changed = Boolean(desk) && (business.trim() !== desk!.business || notes.trim() !== desk!.notes.trim());
  const all = (calls ?? []).filter((c) => isDeskMessage(c.transcript));
  const left = inboxThreads(calls ?? []).filter((t) => t.waiting && isDeskMessage(t.latest.transcript)).length;

  return (
    <div className="fit" style={{ overflowY: 'auto' }}>
      <PageHeader title="Receptionist" sub={desk === undefined ? '' : desk?.locked ? 'Not in your plan' : on ? (spent ? `Its minutes are used up. Missed calls go to voicemail until ${again}.` : 'On. It answers the calls you miss.') : 'Off. Missed calls go to voicemail.'}>
        {desk && !desk.locked && (on
          ? <button type="button" className="btn btn-lg" disabled={saving} onClick={() => void save(false, 'The receptionist is off. Missed calls go to voicemail.')}>Turn off</button>
          : <button type="button" className="btn btn-lg btn-primary" disabled={saving || !named} title={named ? undefined : 'Add your business name first'} onClick={() => void save(true, 'Your receptionist answers missed calls from now')}>Turn on</button>)}
      </PageHeader>
      {failed && desk === undefined ? <div className="py-4"><LoadError retry={() => void load()} /></div>
        : desk === null ? <p className="mute" style={{ padding: '24px 0' }}>The receptionist is not open for your account yet.</p>
        : desk?.locked ? (
          <div style={{ maxWidth: 620, padding: '32px 0' }}>
            <h2 className="lead-line">Every missed call gets answered, and you get the message.</h2>
            <p className="mute" style={{ margin: '10px 0 22px' }}>An automated assistant answers when you cannot, asks the caller&apos;s name, why they called and when to call back, and puts the message in your Inbox. It is part of the {plansWith('receptionist')} plans.</p>
            <Link href="/v2/billing" className="btn btn-lg btn-primary no-underline">See plans</Link>
          </div>
        )
        : (
          <>
          {(on || all.length > 0) && month && (
            <div className="day bleed"><div className="day-top"><h2>{month.desk.calls === 0 ? 'No calls to answer in the last 30 days.' : `${month.desk.calls} ${month.desk.calls === 1 ? 'call' : 'calls'} answered`}{month.desk.calls > 0 && <span>in the last 30 days, {left === 0 ? 'nobody waits for a call back' : `${left} ${left === 1 ? 'waits' : 'wait'} for a call back`}</span>}</h2>{use && <p className="mute m-0 num whitespace-nowrap">{use.used} of {use.included} minutes used this month</p>}</div></div>
          )}
          <div className="with-aside bleed">
            <section>
              {(on || all.length > 0) && (
                <div style={{ marginBottom: 28 }}>
                  <div className="block-head"><h2>Messages it took</h2><Link href="/v2/inbox">Open Inbox</Link></div>
                  {all.length === 0 ? <p className="mute m-0">None in the last 30 days. They show here and in your Inbox.</p>
                    : all.slice(0, 5).map((c) => (
                      <Link key={c.id} href={`/v2/inbox?call=${c.id}`} className="todo no-underline" style={{ color: 'inherit' }}>
                        <span className="todo-pic" aria-hidden="true"><Bot size={17} /></span>
                        <span className="grow"><b>{deskName(c.summary) ?? c.contact}</b><small>{saidSomething(c.summary) ? deskWords(c.summary) : 'Hung up without leaving a message'}</small></span>
                        <span className="when">{ago(c.at)}</span>
                      </Link>
                    ))}
                </div>
              )}
              {on || all.length > 0 ? <div className="block-head"><h2>What it knows</h2></div> : <>
              <h2 className="lead-line" style={{ maxWidth: 620 }}>Every missed call gets answered, and you get the message.</h2>
              <p className="mute" style={{ maxWidth: 620, margin: '10px 0 26px' }}>When you cannot pick up, an automated assistant answers, says what it is, and asks for the caller&apos;s name, why they called and when to call back. The message lands in your Inbox as text, and you get a notification and an email. English only for now.</p></>}
              <form className="flex flex-col gap-5" style={{ maxWidth: 620 }} onSubmit={(e) => { e.preventDefault(); void save(null, 'Saved'); }}>
                <label className="formrow"><span className="font-semibold text-[var(--ink)]">Business name</span>
                  <input value={business} maxLength={MAX_BUSINESS} disabled={!desk} onChange={(e) => setBusiness(e.target.value)} placeholder="Northwind Dental" className="field" style={{ minHeight: 40 }} />
                  <span>The first thing callers hear. {on ? '' : 'Needed before you turn it on.'}</span>
                </label>
                <label className="formrow"><span className="font-semibold text-[var(--ink)]">What it may tell callers</span>
                  <textarea value={notes} maxLength={MAX_NOTES} rows={5} disabled={!desk} onChange={(e) => setNotes(e.target.value)} placeholder="We are open Monday to Friday, 9 to 5 Pacific. We are at 1 Main Street, Portland." className="field" style={{ padding: '10px 12px' }} />
                  <span>Facts only: opening hours, your address, what you do. It greets callers by itself, answers simple questions from these facts and takes a message for the rest. It never quotes prices or books times.</span>
                </label>
                <div><button type="submit" className="btn btn-40" disabled={saving || !changed}>{saving ? 'Saving…' : kept && !changed ? <><Check size={15} color="var(--ok)" aria-hidden="true" />Saved</> : 'Save'}</button></div>
              </form>
            </section>
            <aside>
              <div>
                <Pic name="desk" width={170} />
                <h3 className="h15" style={{ margin: '14px 0 12px' }}>What callers hear</h3>
                <div className="flex flex-col gap-2">
                  <div className="bub" style={{ background: '#fff', maxWidth: '100%' }}><p>{greeting(business.trim())}</p></div>
                  <div className="bub" style={{ background: '#fff', maxWidth: '100%' }}><p>What are you calling about?</p></div>
                  <div className="bub" style={{ background: '#fff', maxWidth: '100%' }}><p>When would you like a call back?</p></div>
                  <div className="bub" style={{ background: '#fff', maxWidth: '100%' }}><p>{GOODBYE}</p></div>
                </div>
                <p className="mute" style={{ margin: '10px 0 0' }}>The questions are in its own words, so they vary a little from call to call.</p>
              </div>
            </aside>
          </div>
          </>
        )}
    </div>
  );
}
