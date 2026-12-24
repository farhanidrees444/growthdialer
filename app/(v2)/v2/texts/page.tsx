'use client';

import { SplitHandle } from '@/components/v2/split-handle';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, MessageSquare, Phone } from 'lucide-react';
import { useCalls, type CallItem } from '@/components/v2/use-calls';
import { Avatar, PageHeader, ago } from '@/components/v2/ui';
import { PhoneNumber } from '@/components/v2/phone-number';
import { callsWith } from '@/components/v2/lead';
import { useNav } from '@/components/v2/nav-context';
import { Pic } from '@/components/v2/pic';
import { phoneInfo } from '@/lib/v2/phone-info';
import { Conversation, useTexts } from '@/components/v2/texts';
import type { TextThread } from '@/lib/v2/texting-rules';

const isNumber = (v: string) => /^\+\d{7,15}$/.test(v);

/** Where the business stands with the carriers, in one line, with the one thing to do next. */
const SETUP: Record<string, { text: string; action?: string; bad?: boolean }> = {
  draft: { text: 'To text US numbers, register your business with the carriers once. It takes about 10 minutes, then 5 to 10 business days of review.', action: 'Set up texting' },
  ready: { text: 'Your details are saved. Send them for review to start texting US numbers.', action: 'Finish setup' },
  brand_pending: { text: 'Your registration is in review. This takes 5 to 10 business days. You can text US numbers once it is approved.' },
  campaign_pending: { text: 'Your registration is in review. This takes 5 to 10 business days. You can text US numbers once it is approved.' },
  brand_failed: { text: 'Your registration needs a change before the carriers approve it.', action: 'See what to fix', bad: true },
  rejected: { text: 'Your registration needs a change before the carriers approve it.', action: 'See what to fix', bad: true },
};

export default function TextsPage() {
  const router = useRouter();
  const { limits, role } = useNav();
  const { calls } = useCalls(14);
  const texts = useTexts();
  const [open, setOpen] = useState<string | null>(null);
  const [setup, setSetup] = useState<string | null>(null);

  // A lead, a call or the Inbox hands over a number to text (kept out of the address bar).
  useEffect(() => {
    try {
      const handed = sessionStorage.getItem('gd_v2_text_number');
      if (handed && /^\+\d{8,15}$/.test(handed)) { sessionStorage.removeItem('gd_v2_text_number'); queueMicrotask(() => setOpen(handed)); }
    } catch { /* open Texts as usual */ }
  }, []);
  useEffect(() => {
    let alive = true;
    void fetch('/api/v2/messaging', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { available?: boolean; status?: string } | null) => { if (alive && d?.available) setSetup(d.status ?? 'draft'); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  // Texts go out from your own number, and that comes with a plan.
  const locked = limits.numbers === 0 && texts.threads !== null && texts.threads.length === 0;
  const step = setup ? SETUP[setup] : null;
  return (
    <div className="fit">
      <PageHeader title="Texts" sub={texts.unread > 0 ? `${texts.unread} new ${texts.unread === 1 ? 'text' : 'texts'}` : 'Texts and calls with each person, in one place'} />
      {locked ? (
        <div className="q-scroll bleed">
          <div className="empty">
            <Pic name="texts" />
            <h2 className="h22">Texts go out from your own number</h2>
            <p>Your business number comes with a plan. People can then text you back, and texts and calls with each person stand together here.</p>
            {role === 'admin' && <Link href="/v2/billing" className="btn btn-lg btn-primary no-underline">See plans</Link>}
          </div>
        </div>
      ) : <>
      {step && (
        <div className={`strip bleed ${step.bad ? 'bad' : ''}`} role="status">
          <span style={{ display: 'block', flex: '1 1 300px' }}>{step.text}</span>
          {step.action && <Link href="/v2/settings/texting" className="btn btn-primary no-underline">{step.action}</Link>}
        </div>
      )}
      <TextsPane
        threads={texts.threads} calls={calls} open={open} setOpen={setOpen} reload={() => void texts.reload()}
        call={(number) => { try { sessionStorage.setItem('gd_v2_dial_number', number); } catch { /* the Dialer opens empty */ } router.push('/v2/dialer'); }}
      />
      </>}
    </div>
  );
}

/** A typed number as +country…, or null. Ten digits are read as a US or Canadian number. */
function asNumber(typed: string): string | null {
  const d = typed.replace(/[^\d+]/g, '');
  const n = d.startsWith('+') ? d : d.length === 10 ? `+1${d}` : d.length === 11 && d.startsWith('1') ? `+${d}` : '';
  return /^\+\d{8,15}$/.test(n) ? n : null;
}

/** Texts: one line per person, and the conversation beside it. */
function TextsPane({ threads, calls, open, setOpen, reload, call }: {
  threads: TextThread[] | null; calls: CallItem[] | null; open: string | null;
  setOpen: (n: string | null) => void; reload: () => void; call: (number: string) => void;
}) {
  const [typed, setTyped] = useState('');
  const [bad, setBad] = useState(false);
  const [onPhone, setOnPhone] = useState(false);
  // Letters look for a lead by name or company; a full number starts a text to it.
  const [found, setFound] = useState<Array<{ id: string; name: string | null; company: string | null; phone: string | null }>>([]);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const looking = /[a-z]/i.test(typed) && typed.trim().length > 1;
  useEffect(() => {
    if (!looking) { queueMicrotask(() => setFound([])); return undefined; }
    const stop = new AbortController();
    const timer = window.setTimeout(() => {
      void fetch(`/api/v2/leads?page=0&q=${encodeURIComponent(typed.trim())}`, { credentials: 'same-origin', signal: stop.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((d: { leads?: typeof found } | null) => setFound((d?.leads ?? []).filter((l) => /^\+\d{8,15}$/.test(l.phone ?? '')).slice(0, 6))).catch(() => undefined);
    }, 250);
    return () => { window.clearTimeout(timer); stop.abort(); };
  }, [typed, looking]);
  const choose = (l: (typeof found)[number]) => { setPicked((p) => (l.name ? { ...p, [l.phone!]: l.name } : p)); setOpen(l.phone); setTyped(''); setBad(false); setOnPhone(true); };
  const nameOf = (number: string) => {
    const saved = picked[number] ?? (threads as Array<TextThread & { name?: string | null }> | null)?.find((t) => t.number === number)?.name;
    if (saved) return saved;
    const known = calls?.find((c) => c.number === number && !isNumber(c.contact) && c.contact !== 'Hidden number')?.contact;
    return known ?? phoneInfo(number).text;
  };
  const current = open ?? threads?.[0]?.number ?? null;
  const info = phoneInfo(current);
  const start = (e: React.FormEvent) => {
    e.preventDefault();
    if (looking) { if (found[0]) choose(found[0]); else setBad(true); return; }
    const n = asNumber(typed);
    if (!n) { setBad(true); return; }
    setOpen(n); setTyped(''); setBad(false); setOnPhone(true);
  };
  return (
    <div className="split bleed" data-open={onPhone}>
      <section className="split-list" aria-label="People you text with">
        <form className="q-tools" onSubmit={start}>
          <div className="flex w-full gap-2">
            <div className="flex-1"><label htmlFor="text-new" className="sr-only">Name or number to text</label><input id="text-new" className="field w-full" autoComplete="off" value={typed} onChange={(e) => { setTyped(e.target.value); setBad(false); }} placeholder="Name or number to text" aria-invalid={bad} /></div>
            <button type="submit" className="btn" disabled={!typed.trim()}><MessageSquare size={15} aria-hidden="true" />New text</button>
          </div>
          {bad && <div role="alert" className="w-full text-[var(--bad)]">{looking ? 'No lead with that name. Type the full number instead.' : 'Type the full number with its area code.'}</div>}
          {found.length > 0 && <ul className="text-found">{found.map((l) => <li key={l.id}><button type="button" onClick={() => choose(l)}><b>{l.name ?? phoneInfo(l.phone).text}</b><small>{[l.company, phoneInfo(l.phone).text].filter(Boolean).join(', ')}</small></button></li>)}</ul>}
        </form>
        <div className="split-scroll">
          {!threads ? Array.from({ length: 6 }, (_, i) => <div key={i} className="irow"><span className="skel" style={{ width: 36, height: 36, borderRadius: '50%' }} /><span className="skel" style={{ height: 12, width: `${35 + (i % 3) * 12}%` }} /></div>)
            : threads.length === 0 && !open ? (
              <div className="empty" style={{ padding: '64px 24px' }}>
                <Pic name="texts" />
                <h2>No texts yet</h2><p>Type a name or a number above, or press Text on a lead or after a call. Replies show here.</p>
              </div>
            ) : (
              <>
                {open && !threads.some((t) => t.number === open) && (
                  <button type="button" className="irow" aria-current="true" onClick={() => setOnPhone(true)}><Avatar name={nameOf(open)} size={36} /><span className="grow"><b>{nameOf(open)}</b><small>New conversation</small></span></button>
                )}
                {threads.map((t) => (
                  <button key={t.number} type="button" className="irow" aria-current={current === t.number ? 'true' : undefined} onClick={() => { setOpen(t.number); setOnPhone(true); }}>
                    <Avatar name={nameOf(t.number)} size={36} />
                    <span className="grow"><b>{nameOf(t.number)}</b><small><span className="truncate">{t.last.direction === 'outgoing' ? 'You: ' : ''}{t.last.body}</span></small></span>
                    <small>{t.unread > 0 ? <span className="unread num" aria-label={`${t.unread} new`}>{t.unread}</span> : ago(t.last.created_at)}</small>
                  </button>
                ))}
              </>
            )}
        </div>
      </section>
      <SplitHandle name="texts" label="Room for the list and the conversation" />
      <section className="split-detail" aria-label="Conversation">
        {current && (
          <>
            <button type="button" className="btn btn-ghost split-back" onClick={() => setOnPhone(false)}><ChevronLeft size={17} aria-hidden="true" />Texts</button>
            <div className="d-head">
              <Avatar name={nameOf(current)} size={48} />
              <div className="grow"><h2>{nameOf(current)}</h2><div className="flex flex-wrap items-center gap-x-3 mute"><PhoneNumber value={current} copy />{info.place}</div></div>
              <button type="button" className="btn btn-lg" onClick={() => call(current)}><Phone size={16} color="var(--violet)" aria-hidden="true" />Call</button>
            </div>
            <Conversation key={current} number={current} name={nameOf(current)} calls={callsWith(calls, current)} onSent={reload} />
          </>
        )}
      </section>
    </div>
  );
}
