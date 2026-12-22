'use client';

import type { ReactNode } from 'react';
import { Phone, PhoneCall, Voicemail } from 'lucide-react';
import { Avatar, ago } from '@/components/v2/ui';
import { Flag, PhoneNumber } from '@/components/v2/phone-number';
import { Result } from '@/components/v2/lead';
import { phoneInfo, timeThere } from '@/lib/v2/phone-info';

export interface StageLane { key: string; name: string | null; phone: string; company: string | null; state: string; kind: 'ring' | 'voicemail'; over: boolean; time: string }
export interface SessionCall { key: string; name: string | null; phone: string; result: string; at: number | null }

const LANE = 92;
const GAP = 12;

/** The moment before a conversation: every ringing line runs into "You". One lane per real call, up to five. */
export function RingingStage({ lanes, title, text, children }: { lanes: StageLane[]; title: string; text: string; children?: ReactNode }) {
  const shown = lanes.slice(0, 5);
  const height = Math.max(LANE * 2, shown.length * LANE + Math.max(0, shown.length - 1) * GAP);
  const offset = (height - (shown.length * LANE + Math.max(0, shown.length - 1) * GAP)) / 2;
  const mid = height / 2;
  return (
    <section className="stage bleed" role="status" aria-label={shown.length === 0 ? 'Starting the calls' : `${shown.length} ${shown.length === 1 ? 'line' : 'lines'} ringing`}>
      <div className="stage-grid">
        <div>
          <div className="stage-lanes">
            {shown.length === 0 && <div className="stage-lane"><b>Starting the calls…</b></div>}
            {shown.map((l) => {
              const info = phoneInfo(l.phone);
              const sub = [l.company, info.place, timeThere(info.timeZone)].filter(Boolean).join(', ');
              return (
                <div key={l.key} className="stage-lane" data-over={l.over} data-state={l.kind}>
                  {l.name ? <Avatar name={l.name} size={44} /> : <span className="avatar" style={{ width: 44, height: 44, background: '#43306b', color: '#fff' }} aria-hidden="true"><Phone size={18} /></span>}
                  <div className="min-w-0"><b>{l.name ?? info.text}</b><small><Flag code={info.country} width={16} />{sub}</small></div>
                  <div className="stage-state num"><span>{l.kind === 'voicemail' ? <Voicemail size={15} aria-hidden="true" /> : !l.over && <PhoneCall size={15} aria-hidden="true" />}{l.state}</span>{l.time}</div>
                </div>
              );
            })}
          </div>
        </div>
        <svg className="wire-box" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true" style={{ height }}>
          {shown.map((l, i) => { const y = offset + i * (LANE + GAP) + LANE / 2; return <path key={l.key} className="wire" data-over={l.over} d={`M0 ${y} C 50 ${y}, 50 ${mid}, 100 ${mid}`} />; })}
        </svg>
        <div className="stage-you"><div><i aria-hidden="true" /><strong>You</strong></div><p><b>{title}</b>{text}</p></div>
      </div>
      {children && <div className="stage-act">{children}</div>}
    </section>
  );
}

export function UpNext({ leads, left }: { leads: Array<{ id: string; name: string | null; phone: string | null; company: string | null }>; left: number }) {
  return (
    <>
      <div className="h-line"><h2>Up next</h2><span className="mute">{left > 0 ? `${left.toLocaleString()} left after this` : 'This is the last one'}</span></div>
      {leads.map((l) => {
        const info = phoneInfo(l.phone);
        return (
          <div key={l.id} className="prow">
            <Avatar name={l.name} />
            <div><b>{l.name ?? <PhoneNumber value={l.phone} />}</b><small>{l.name ? <PhoneNumber value={l.phone} flagWidth={16} /> : l.company ?? 'No name yet'}</small></div>
            <span className="push truncate">{[info.place, timeThere(info.timeZone)].filter(Boolean).join(', ')}</span>
          </div>
        );
      })}
    </>
  );
}

/** The calls made since the page was opened, newest first. */
export function ResultList({ calls }: { calls: SessionCall[] }) {
  const spoke = calls.filter((c) => !['no_answer', 'voicemail', 'missed', 'stopped'].includes(c.result)).length;
  return (
    <>
      <div className="h-line"><h2>This session</h2><span className="mute">{calls.length === 0 ? '' : `${calls.length} ${calls.length === 1 ? 'call' : 'calls'}, ${spoke} ${spoke === 1 ? 'conversation' : 'conversations'}`}</span></div>
      {calls.length === 0 && <p className="mute m-0">Calls you make now are listed here with how they went.</p>}
      {calls.slice(0, 30).map((c) => (
        <div key={c.key} className="prow">
          <Avatar name={c.name} />
          <div><b>{c.name ?? <PhoneNumber value={c.phone} />}</b><small>{c.name ? <PhoneNumber value={c.phone} flagWidth={16} /> : 'No name yet'}</small></div>
          <span className="push" style={{ color: 'var(--ink)' }}>{c.result === 'stopped' ? <span className="mute">Stopped</span> : <Result value={c.result} />}</span>
          <span className="when">{c.at ? ago(new Date(c.at).toISOString()).toLowerCase() : ''}</span>
        </div>
      ))}
    </>
  );
}
