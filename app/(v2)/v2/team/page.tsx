'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ChartColumn, Ellipsis, Headphones, History, Link2, Trash2, UserPlus, UserRoundCog } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, LoadError, PageHeader, Tabs, ago } from '@/components/v2/ui';
import { Menu, MenuItem, Pop } from '@/components/v2/controls';
import { InviteForm, LinkReady, sendTeam, type NewLink } from '@/components/v2/invite';
import { useNav } from '@/components/v2/nav-context';
import { Pic } from '@/components/v2/pic';
import { useSaved } from '@/components/v2/saved';
import { ListenBar, useListen } from '@/components/v2/listen-bar';
import { OnPhone, useLiveNow } from '@/components/v2/live-now';
import { useTeam } from '@/components/v2/use-team';
import { formatDuration } from '@/lib/v2/call-view';
import { rate, type Tally } from '@/lib/v2/insights';
import { ROLE_WORD, mayChange, type TeamPerson } from '@/lib/v2/team';

type Range = '1' | '7' | '30';
const BEFORE: Record<Range, string> = { 1: 'yesterday', 7: 'the week before', 30: 'the month before' };
const empty: Tally = { made: 0, pickups: 0, conversations: 0, interested: 0, meetings: 0, talkSeconds: 0, incoming: 0, answered: 0 };

export default function TeamPage() {
  const router = useRouter();
  const { me } = useNav();
  const [range, setRange] = useSaved<Range>('gd_v2_team_range', '7', ['1', '7', '30']);
  const { data, failed, stale, reload } = useTeam(true, Number(range));
  const [inviting, setInviting] = useState(false);
  const [leaving, setLeaving] = useState<TeamPerson | null>(null);
  const [made, setMade] = useState<NewLink | null>(null);
  const [busy, setBusy] = useState(false);
  const people = data?.people ?? [];
  const role = data?.role ?? me?.role ?? 'owner';
  const listen = useListen();
  const { live, canListen } = useLiveNow(data !== null && data.role !== 'rep' && people.length > 1);
  const free = data ? Math.max(0, data.seats - people.length) : 0;
  const of = (p: TeamPerson) => data?.numbers.find((n) => n.userId === p.userId);
  // The one who called most comes first; people who have not joined yet are at the end.
  const rows = [...people].sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active') || (of(b)?.now.made ?? 0) - (of(a)?.now.made ?? 0));
  const total = (data?.numbers ?? []).reduce((t, n) => { for (const k of Object.keys(t) as Array<keyof Tally>) t[k] += n.now[k]; return t; }, { ...empty });
  const most = Math.max(1, ...(data?.numbers ?? []).map((n) => n.now.made));

  const act = async (body: unknown, done: string) => {
    setBusy(true);
    const r = await sendTeam('PATCH', body);
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return false; }
    toast(done, r.stuck ? { description: 'Their leads did not come back. Write to support and we will move them.' } : r.back ? { description: `${r.back.toLocaleString()} ${r.back === 1 ? 'lead' : 'leads'} came back to the owner.` } : undefined);
    void reload();
    return true;
  };
  const newLink = async (p: TeamPerson) => {
    setBusy(true);
    const r = await sendTeam('POST', { email: p.email, role: p.role });
    setBusy(false);
    if (!r.ok || !r.link) { toast.error(r.error); return; }
    setMade({ link: r.link, email: p.email, emailed: r.emailed === true });
    void reload();
  };

  if (data?.role === 'rep') return <div className="fit"><PageHeader title="Team" sub="" /><div className="empty"><Pic name="team" /><h2>You are in {data.owner}’s team</h2><p>The owner and managers see the numbers of everyone here. Yours are in Reports.</p><Link href="/v2/reports" className="btn btn-lg btn-primary no-underline">Open Reports</Link></div></div>;
  const alone = data !== null && people.length <= 1;

  return (
    <div className="fit">
      <PageHeader title="Team" sub={data && !alone ? `${people.length} of ${data.seats} ${data.seats === 1 ? 'seat' : 'seats'} used${live.length ? `, ${live.length} on the phone now` : ''}` : ''}>
        {!alone && <Tabs label="Period" value={range} onChange={setRange} options={[{ value: '1', label: 'Today' }, { value: '7', label: '7 days' }, { value: '30', label: '30 days' }]} />}
        {data && !alone && (free > 0
          ? <Pop label="Invite someone" width={380} open={inviting} onOpenChange={setInviting} focusId="invite-email" triggerClass="btn btn-lg btn-primary" trigger={<><UserPlus size={16} aria-hidden="true" />Invite</>}>{inviting ? <InviteForm onMade={() => void reload()} /> : null}</Pop>
          : <span className="mute keep-wide">{data.paid ? 'Every seat is used' : 'A trial has room for 5 people'}</span>)}
      </PageHeader>
      <ListenBar listen={listen} />
      {failed && !data ? <div className="q-scroll bleed bleed-pad"><div className="py-4"><LoadError retry={() => void reload()} /></div></div> : alone ? (
        <div className="q-scroll bleed">
          <div className="start">
            <div>
              <Pic name="team" width={250} />
              <h2>Call as a team</h2>
              <p>Invite your reps and see here who calls, who gets through and who books meetings. Listen to their calls, and hand them leads from your lists. Each rep sees only their own work.</p>
            </div>
            <InviteForm onMade={() => undefined} />
          </div>
        </div>
      ) : (
        <div className="q-scroll bleed" data-stale={stale}>
          <table className="q q-team">
            <thead><tr><th scope="col" className="c-who">Person</th><th scope="col" style={{ width: 160 }}>Calls made</th><th scope="col" className="n" style={{ width: 84 }}>Picked up</th><th scope="col" className="n" style={{ width: 112 }}>Conversations</th><th scope="col" className="n" style={{ width: 80 }}>Meetings</th><th scope="col" className="n" style={{ width: 84 }}>Talk time</th><th scope="col" style={{ width: 250, paddingLeft: 28 }}>Now</th><th scope="col" style={{ width: 60 }}><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {!data ? Array.from({ length: 4 }, (_, i) => <tr key={i} aria-hidden="true"><th className="c-who"><div className="who"><span className="skel" style={{ width: 32, height: 32, borderRadius: '50%' }} /><span className="skel" style={{ width: 130, height: 12 }} /></div></th><td colSpan={7}><span className="skel" style={{ width: '80%', height: 12 }} /></td></tr>)
                : rows.map((p) => {
                  const on = live.find((x) => x.id === p.userId);
                  const n = of(p), self = p.userId === data.me, joined = p.status === 'active';
                  const t = n?.now ?? empty;
                  const can = mayChange(role, p.role);
                  const see = () => { if (joined && p.userId) router.push(self ? `/v2/reports` : `/v2/reports?person=${p.userId}`); };
                  return (
                    <tr key={p.id ?? p.userId} data-lead={joined || undefined} data-quiet={!joined} onClick={see}>
                      <th scope="row" className="c-who"><div className="who"><Avatar name={joined ? p.name : null} src={p.picture} size={32} /><div className="min-w-0"><b>{p.name}{self ? ' (you)' : ''}</b><small>{joined ? ROLE_WORD[p.role] : `Invited as ${ROLE_WORD[p.role].toLowerCase()}`}</small></div></div></th>
                      {joined ? (
                        <>
                          <td className="t-made"><div className="share num"><b style={{ minWidth: 34 }}>{t.made.toLocaleString()}</b><i aria-hidden="true"><u style={{ width: `${(t.made / most) * 100}%` }} /></i></div><span className="cmp num">{n ? `${n.before.made.toLocaleString()} ${BEFORE[range]}` : ''}</span></td>
                          <td className="n num" data-k="Picked up">{t.made ? `${rate(t.pickups, t.made)}%` : ''}</td><td className="n num" data-k="Conversations">{t.conversations || ''}</td><td className="n num" data-k="Meetings">{t.meetings ? <b style={{ color: 'var(--violet)' }}>{t.meetings}</b> : ''}</td><td className="n num" data-k="Talk time">{t.talkSeconds ? formatDuration(t.talkSeconds) : ''}</td>
                          <td className="t-last">{on ? <div className="now-cell"><OnPhone now={on} />{canListen && !self && on.state === 'talking' && listen.now?.id !== p.userId && <button type="button" className="btn btn-sm" aria-label={`Listen to ${p.name}’s call`} onClick={(e) => { e.stopPropagation(); void listen.start(p.userId!, p.name); }}><Headphones size={14} aria-hidden="true" />Listen</button>}</div> : <span className="mute">{n?.lastCallAt ? `Last call ${ago(n.lastCallAt)}` : 'No calls yet'}</span>}</td>
                        </>
                      ) : <td colSpan={6} className="t-wait">{p.expiresAt && new Date(p.expiresAt) < new Date() ? 'The link has ended. Make a new one.' : `Waiting for them to join. The link works until ${p.expiresAt ? new Date(p.expiresAt).toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''}.`}</td>}
                      <td className="t-act" onClick={(e) => e.stopPropagation()}>
                        <Menu label={`Actions for ${p.name}`} width={220} triggerClass="btn btn-icon36 btn-ghost" trigger={<Ellipsis size={17} aria-hidden="true" />}>
                          {joined && <MenuItem className="mi" onClick={see}><ChartColumn size={16} aria-hidden="true" />{self ? 'Your report' : 'See their report'}</MenuItem>}
                          {joined && <MenuItem className="mi" onClick={() => router.push(self ? '/v2/calls' : `/v2/calls?person=${p.userId}`)}><History size={16} aria-hidden="true" />{self ? 'Your calls' : 'Listen to their calls'}</MenuItem>}
                          {!joined && can && <MenuItem className="mi" disabled={busy} onClick={() => void newLink(p)}><Link2 size={16} aria-hidden="true" />New invitation link</MenuItem>}
                          {role === 'owner' && can && <MenuItem className="mi" disabled={busy} onClick={() => void act({ id: p.id, role: p.role === 'rep' ? 'manager' : 'rep' }, `${p.name} is now a ${p.role === 'rep' ? 'manager' : 'rep'}`)}><UserRoundCog size={16} aria-hidden="true" />{p.role === 'rep' ? 'Make manager' : 'Make rep'}</MenuItem>}
                          {can && <div className="menu-part"><MenuItem className="mi btn-danger-text" disabled={busy} onClick={() => { if (joined) setLeaving(p); else void act({ id: p.id, remove: true }, 'Invitation taken back'); }}><Trash2 size={16} aria-hidden="true" />{joined ? 'Take out of the team' : 'Take back invitation'}</MenuItem></div>}
                        </Menu>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
            {data && rows.filter((p) => p.status === 'active').length > 1 && <tfoot><tr><th scope="row" className="c-who">Everyone</th><td className="num" data-k="Calls"><b>{total.made.toLocaleString()}</b></td><td className="n num" data-k="Picked up">{total.made ? `${rate(total.pickups, total.made)}%` : ''}</td><td className="n num" data-k="Conversations">{total.conversations}</td><td className="n num" data-k="Meetings">{total.meetings}</td><td className="n num" data-k="Talk time">{formatDuration(total.talkSeconds)}</td><td colSpan={2} style={{ paddingLeft: 28 }}><Link href="/v2/reports?person=team" className="link">Team report</Link></td></tr></tfoot>}
          </table>
        </div>
      )}
      {(leaving || made) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-5" data-v2-modal>
          <button type="button" className="absolute inset-0" style={{ background: 'rgba(17,17,24,.4)' }} aria-label="Close" onClick={() => { setLeaving(null); setMade(null); }} />
          <div role="dialog" aria-modal="true" aria-label={leaving ? `Take ${leaving.name} out` : 'Invitation link'} className="relative w-full max-w-[420px] rounded-2xl bg-white p-2 shadow-2xl">
            {made ? <><LinkReady made={made} /><div className="px-[18px] pb-4"><button type="button" className="btn btn-wide" onClick={() => setMade(null)}>Close</button></div></> : leaving && (
              <div className="invite">
                <h3>Take {leaving.name} out of the team?</h3>
                <p className="mute">Leads that were handed to them go back to the owner. Their calls up to now stay in your reports. They keep their own account.</p>
                <div className="flex gap-2"><button type="button" className="btn btn-end" disabled={busy} onClick={() => void act({ id: leaving.id, remove: true }, `${leaving.name} is out of the team`).then((ok) => { if (ok) setLeaving(null); })}>{busy ? 'One moment…' : 'Take out'}</button><button type="button" className="btn" disabled={busy} onClick={() => setLeaving(null)}>Keep</button></div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
