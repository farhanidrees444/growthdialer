'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CircleAlert, Ellipsis, Plus, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import { Drawer, LoadError, PageHeader, ago } from '@/components/v2/ui';
import { ActivityChart, ChartKey, MiniBars } from '@/components/v2/charts';
import { Menu, MenuItem } from '@/components/v2/controls';
import { GetNumber } from '@/components/v2/get-number';
import { useNav } from '@/components/v2/nav-context';
import { Flag, PhoneNumber } from '@/components/v2/phone-number';
import { Pic } from '@/components/v2/pic';
import { formatDuration } from '@/lib/v2/call-view';
import { rate } from '@/lib/v2/insights';
import type { Care, CareLevel, NumberUse, Reach } from '@/lib/v2/number-care';
import { phoneInfo } from '@/lib/v2/phone-info';

interface Mine { id: string; phone: string; label: string | null; main: boolean; since: string | null; today: number; use: NumberUse; care: Care }
interface Data { cap: number; numbers: Mine[]; reach: Reach[]; lift: { local: number; other: number } | null }

const DOT: Record<CareLevel, string> = { good: 'var(--ok)', learning: '#a5a5b3', unused: '#a5a5b3', new: 'var(--violet)', watch: 'var(--wait)', rest: 'var(--wait)', spam: 'var(--bad)' };
const pretty = (phone: string) => phoneInfo(phone).text;
const shortDay = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString([], { month: 'short', day: 'numeric' }); };
const date = (iso: string) => new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

export default function NumbersPage() {
  const { limits } = useNav();
  /** On the free trial a plan has to come before a business number. */
  const trial = limits.numbers === 0;
  const [callsFrom, setCallsFrom] = useState<string | null>(null);
  useEffect(() => {
    if (!trial) return;
    let alive = true;
    void fetch('/api/v2/plan', { credentials: 'same-origin', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((d: { callsFrom?: string | null } | null) => { if (alive) setCallsFrom(d?.callsFrom ?? null); }).catch(() => undefined);
    return () => { alive = false; };
  }, [trial]);
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  /** The panel for a new number: closed, open, or open for one place. */
  const [adding, setAdding] = useState<{ wish: Reach | null } | null>(null);
  const [all, setAll] = useState(false);

  const load = useCallback(async () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await fetch(`/api/v2/numbers?tz=${encodeURIComponent(tz)}`, { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as Data);
      setFailed(false);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  const numbers = data?.numbers ?? [];
  const current = numbers.find((n) => n.id === open) ?? null;
  const makeMain = async (n: Mine) => {
    try {
      const res = await fetch(`/api/numbers/${n.id}`, { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ isDefault: true }) });
      if (!res.ok) throw new Error(String(res.status));
      await load();
    } catch { toast.error('We could not change your main number. Try again.'); }
  };
  const left = numbers.reduce((sum, n) => sum + Math.max(0, (data?.cap ?? 100) - n.today), 0);
  const reach = data?.reach ?? [];
  const people = reach.reduce((sum, r) => sum + r.leads, 0), near = reach.filter((r) => r.mine).reduce((sum, r) => sum + r.leads, 0);
  const bad = numbers.find((n) => n.care.level === 'spam' || n.care.level === 'watch');
  const peak = Math.max(1, ...reach.map((r) => r.leads));

  return (
    <div className="fit" style={{ overflowY: 'auto' }}>
      <PageHeader title="Numbers" sub={data && !trial ? `${numbers.length} of ${limits.numbers} in your plan${numbers.length ? `, ${left.toLocaleString()} calls left today` : ''}` : ''}>
        {trial ? <Link href="/v2/billing" className="btn btn-lg no-underline">Get a business number</Link> : <button type="button" className="btn btn-lg btn-primary" onClick={() => setAdding({ wish: null })}><Plus size={16} aria-hidden="true" />Get a number</button>}
      </PageHeader>
      {failed && !data && <div className="py-4"><LoadError retry={() => void load()} /></div>}
      {bad && (
        <div className={`strip bleed ${bad.care.level === 'spam' ? 'bad' : 'warn'}`} role="status">
          <CircleAlert size={18} aria-hidden="true" /><span><b>{pretty(bad.phone)}: {bad.care.label.toLowerCase()}.</b> {bad.care.why}</span>
          <button type="button" className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setOpen(bad.id)}>What to do</button>
        </div>
      )}

      {data && numbers.length === 0 && trial ? (
        <div className="own-page">
          <h2 className="h22">On the trial you call from our number</h2>
          <p className="mute">People see a GrowthDialer number when you call. Nothing to set up: open the Dialer and start.</p>
          {callsFrom && <div className="own-row"><PhoneNumber value={callsFrom} className="big" /><span className="tag">Shared by trials</span></div>}
          <div className="own-plan"><b>Your own number comes with a plan</b><p>Calls back ring here, voicemails and texts land in your Inbox, and you can pick a local area code.</p><Link href="/v2/billing" className="link">See plans</Link></div>
        </div>
      ) : data && numbers.length === 0 ? (
        <div className="empty">
          <Pic name="keys" /><h2>You do not have a number yet</h2><p>People see it when you call, and call you back on it.</p>
          <button type="button" className="btn btn-lg btn-primary" onClick={() => setAdding({ wish: null })}>Get a number</button>
        </div>
      ) : (
        <div className="bleed shrink-0">
          <table className="q q-nums">
            <thead><tr><th scope="col">Number</th><th scope="col" style={{ width: '14%' }}>Today</th><th scope="col" style={{ width: '27%' }}>Last 30 days</th><th scope="col" style={{ width: '25%' }}>How it is doing</th><th scope="col" style={{ width: 64 }}><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {!data ? [0, 1].map((i) => <tr key={i} aria-hidden="true"><th><span className="skel" style={{ width: 160, height: 14 }} /></th><td><span className="skel" style={{ width: 90, height: 12 }} /></td><td><span className="skel" style={{ width: 200, height: 26 }} /></td><td><span className="skel" style={{ width: 130, height: 12 }} /></td><td /></tr>)
                : numbers.map((n) => {
                  const info = phoneInfo(n.phone), u = n.use;
                  return (
                    <tr key={n.id} data-lead onClick={() => setOpen(n.id)}>
                      <th scope="row"><div className="flex items-center gap-3.5"><Flag code={info.country} width={28} /><div className="min-w-0"><PhoneNumber value={n.phone} copy className="no-flag big" /><small>{n.label ?? info.place}{n.main && numbers.length > 1 && <span className="tag tag-violet">Main</span>}</small></div></div></th>
                      <td><span className="num">{n.today} <span className="mute">of {data.cap}</span></span><span className="meter" aria-hidden="true"><i style={{ width: `${Math.min(100, (n.today / data.cap) * 100)}%`, background: n.today >= data.cap ? 'var(--wait)' : undefined }} /></span></td>
                      <td><div className="num-month"><MiniBars days={u.days} label={`${u.made} calls in 30 days, ${u.pickups} picked up`} /><span className="num">{u.made ? <><b>{rate(u.pickups, u.made)}%</b><small>of {u.made.toLocaleString()} picked up</small></> : <small>No calls yet</small>}</span></div></td>
                      <td><span className="result"><i style={{ background: DOT[n.care.level] }} aria-hidden="true" />{n.care.label}</span><small className="num-why">{n.care.why}</small></td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <Menu label={`More for ${pretty(n.phone)}`} triggerClass="btn btn-icon36 btn-ghost" trigger={<Ellipsis size={17} aria-hidden="true" />} width={200}>
                          <MenuItem className="mi" onClick={() => setOpen(n.id)}>Open</MenuItem>
                          {!n.main && <MenuItem className="mi" onClick={() => void makeMain(n)}>Make it my main number</MenuItem>}
                        </Menu>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {data && reach.length > 0 && numbers.length > 0 && (
        <section className="reach">
          <div className="block-head"><h2>Where your leads are</h2></div>
          <p className="reach-say">{near > 0 ? <><b>{near.toLocaleString()} of {people.toLocaleString()}</b> leads see a number from their own area when you call.</> : <>None of your {people.toLocaleString()} leads see a number from their own area when you call.</>}{data.lift ? (data.lift.local > data.lift.other ? <> {data.lift.local}% of those calls are picked up, and {data.lift.other}% of the others.</> : <> So far that makes no difference for you: {data.lift.local}% pick up a local number, {data.lift.other}% another one.</>) : <> A local number is easier to trust. Once you have enough calls, we show what it brings you.</>}</p>
          <table className="q q-reach">
            <thead><tr><th scope="col">Place</th><th scope="col" style={{ width: '32%' }}>Leads</th><th scope="col" className="n" style={{ width: '13%' }}>Picked up</th><th scope="col" style={{ width: '27%', paddingLeft: 32 }}>Your number there</th></tr></thead>
            <tbody>
              {reach.slice(0, all ? 40 : 6).map((r) => (
                <tr key={r.place}>
                  <th scope="row"><span className="flex items-center gap-2.5"><Flag code={r.country} width={20} />{r.place}</span></th>
                  <td><div className="share num"><b>{r.leads.toLocaleString()}</b><i aria-hidden="true"><u style={{ width: `${(r.leads / peak) * 100}%` }} /></i></div></td>
                  <td className="n num">{r.made >= 10 ? `${rate(r.pickups, r.made)}%` : <span className="mute">{r.made ? 'Few calls' : 'Not called'}</span>}</td>
                  <td style={{ paddingLeft: 32 }}>{r.mine ? <span className="num">{pretty(r.mine)}</span> : <button type="button" className="link" onClick={() => setAdding({ wish: r })}>Get a local number</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {reach.length > 6 && <button type="button" className="btn btn-sm" onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show all ${reach.length} places`}</button>}
        </section>
      )}

      <Drawer open={adding !== null} onClose={() => setAdding(null)} title="Get a number" sub={adding?.wish ? `For your ${adding.wish.leads.toLocaleString()} leads in ${adding.wish.place}` : 'Pick a place your leads know'}>
        {adding && <GetNumber key={adding.wish?.place ?? 'any'} wish={adding.wish} reach={reach} have={numbers.length} holds={limits.numbers} onGot={() => void load()} />}
      </Drawer>
      <Drawer open={current !== null} onClose={() => setOpen(null)} title={current ? pretty(current.phone) : ''} sub={current ? [current.label, phoneInfo(current.phone).place].filter(Boolean).join(', ') : ''} avatar={current ? <Flag code={phoneInfo(current.phone).country} width={38} /> : undefined}>
        {current && data && <NumberCard key={current.id} n={current} cap={data.cap} only={numbers.length === 1} changed={load} main={() => void makeMain(current)} gone={() => { setOpen(null); void load(); }} />}
      </Drawer>
    </div>
  );
}

/** One number: how it is doing and why, its month, and what can be changed. */
function NumberCard({ n, cap, only, changed, main, gone }: { n: Mine; cap: number; only: boolean; changed: () => Promise<void>; main: () => void; gone: () => void }) {
  const [label, setLabel] = useState(n.label ?? '');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const u = n.use;
  const saveName = async () => {
    const next = label.trim();
    if (next === (n.label ?? '') || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/numbers/${n.id}/label`, { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label: next }) });
      if (!res.ok) throw new Error(String(res.status));
      await changed();
    } catch { toast.error('We could not save the name. Try again.'); } finally { setBusy(false); }
  };
  const giveUp = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/numbers/${n.id}`, { method: 'DELETE', credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      toast(`${pretty(n.phone)} is given up`);
      gone();
    } catch { toast.error('We could not give up this number. Try again.'); setBusy(false); }
  };
  const facts: Array<[string, string]> = [
    ['Calls today', `${n.today} of ${cap}`], ['Calls made', u.made.toLocaleString()], ['Picked up', u.made ? `${u.pickups.toLocaleString()}, ${rate(u.pickups, u.made)}%` : '0'], ['Talked 30 sec or more', u.conversations.toLocaleString()],
    ['Meetings', u.meetings.toLocaleString()], ['Talk time', formatDuration(u.talkSeconds)], ['People who called it', u.incoming ? `${u.incoming.toLocaleString()}, you answered ${u.answered.toLocaleString()}` : '0'], ['Last call', u.lastAt ? ago(u.lastAt) : 'None yet'], ...(n.since ? [['Yours since', date(n.since)] as [string, string]] : []),
  ];
  return (
    <div className="numc">
      <div className="numc-care" data-level={n.care.level}><span className="result"><i style={{ background: DOT[n.care.level] }} aria-hidden="true" /><b>{n.care.label}</b></span><p>{n.care.why}</p>{n.care.todo && <p><TrendingUp size={15} aria-hidden="true" />{n.care.todo}</p>}</div>
      {u.made > 0 && <div><div className="block-head"><h2>Last 30 days</h2><ChartKey /></div><ActivityChart slices={u.days} label={shortDay} long={shortDay} height={150} labels={5} summary={`${u.made} calls, ${u.pickups} picked up. Use the arrow keys to read each day.`} /></div>}
      <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl>
      <label className="formrow">Name, only you see it<input className="field" value={label} maxLength={40} placeholder="For example Sales, West Coast" onChange={(e) => setLabel(e.target.value)} onBlur={() => void saveName()} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
      <div className="flex flex-wrap gap-2"><Link href={`/v2/calls?days=30&line=${encodeURIComponent(n.phone)}`} className="btn no-underline">See its calls</Link>{!n.main && <button type="button" className="btn" onClick={main}>Make it my main number</button>}</div>
      <div className="numc-end">
        {asking ? <><span>Give up {pretty(n.phone)}? You cannot get it back{only ? ', and it is the only number you have' : ''}.</span><div className="flex gap-2"><button type="button" className="btn btn-end" disabled={busy} onClick={() => void giveUp()}>{busy ? 'One moment…' : 'Give it up'}</button><button type="button" className="btn" disabled={busy} onClick={() => setAsking(false)}>Keep</button></div></>
          : <button type="button" className="btn btn-ghost btn-danger-text" onClick={() => setAsking(true)}>Give up this number</button>}
      </div>
    </div>
  );
}
