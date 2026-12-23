'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Phone, PhoneCall, Voicemail } from 'lucide-react';
import { Avatar } from '@/components/v2/ui';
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

export interface ListLine {
  key: string; name: string | null; phone: string; company: string | null;
  /** ring = being called now, talk = on the line, wait = not called yet, over = finished in this session. */
  state: 'ring' | 'talk' | 'wait' | 'over'; label: string; result?: string; time?: string;
}

/** The list you are calling, with the calls happening inside it: finished rows, the live ones, then who is next. */
export function LiveList({ lines, left, spoke }: { lines: ListLine[]; left: number | null; spoke: number }) {
  const done = lines.filter((l) => l.state === 'over').length;
  const total = left === null ? null : done + lines.filter((l) => l.state === 'ring' || l.state === 'talk').length + left;
  const live = useRef<HTMLTableRowElement>(null);
  const firstLive = lines.find((l) => l.state === 'ring' || l.state === 'talk')?.key ?? null;
  useEffect(() => { live.current?.scrollIntoView({ block: 'center' }); }, [firstLive]);
  return (
    <div className="live-wrap bleed">
      <div className="live-bar num">
        {left !== null && <span><b>{left.toLocaleString()}</b> left</span>}
        <span><b>{done}</b> done</span>
        <span><b>{spoke}</b> {spoke === 1 ? 'conversation' : 'conversations'}</span>
        {total !== null && total > 0 && <div className="progress" role="img" aria-label={`${done} of ${total} called`}><i style={{ width: `${Math.max(2, (done / total) * 100)}%` }} /></div>}
      </div>
      <div className="live-scroll">
        <table className="q q-live">
          <thead><tr><th scope="col" className="l-state">Status</th><th scope="col">Lead</th><th scope="col" className="l-phone">Phone</th><th scope="col" className="l-time">Their time</th></tr></thead>
          <tbody>
            {lines.map((l) => {
              const info = phoneInfo(l.phone);
              return (
                <tr key={l.key} data-state={l.state} ref={l.key === firstLive ? live : undefined}>
                  <td className="l-state">{l.state === 'over' && l.result ? (l.result === 'stopped' ? <span className="mute">Stopped</span> : <Result value={l.result} />)
                    : <span className="pill" data-state={l.state}>{l.state === 'ring' && <i aria-hidden="true" />}{l.label}{l.time ? <span className="num">{l.time}</span> : null}</span>}</td>
                  <th scope="row"><div className="who"><Avatar name={l.name} size={30} /><div className="min-w-0"><b>{l.name ?? info.text}</b><small>{[l.company, info.place].filter(Boolean).join(', ')}</small></div></div></th>
                  <td className="l-phone"><PhoneNumber value={l.phone} /></td>
                  <td className="l-time num">{timeThere(info.timeZone)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
