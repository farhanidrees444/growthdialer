/**
 * Small moving drawings for pages that have nothing to show yet, and for moments when the work is done.
 * They are drawn here, in the app's own colors, about calling. Every motion is slow with a long rest,
 * and stands still for people who ask their device for less motion (see `.pic` in v2.css).
 */
import type { ReactNode } from 'react';

const V = '#5a49e6', V2 = '#8f7ff2', V3 = '#cdc6fb', T = '#efecfe', INK = '#25223f', W = '#fff', SUN = '#f5a742', OK = '#1f9d6a', LINE = '#dedaf7';

const Handset = ({ x = 0, y = 0, s = 1, fill = V }: { x?: number; y?: number; s?: number; fill?: string }) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} fill={fill} d="M10.2 2.6 4.9 4.3C3.3 4.8 2.3 6.3 2.4 8c1 15.3 12.3 26.6 27.6 27.6 1.7.1 3.2-.9 3.7-2.5l1.7-5.3c.5-1.6-.2-3.3-1.7-4.1l-6-3.1c-1.5-.8-3.3-.4-4.3.9l-1.5 1.8c-3.5-1.7-6.2-4.4-7.9-7.9l1.8-1.5c1.3-1 1.7-2.8.9-4.3l-3.1-6c-.8-1.5-2.5-2.2-4.1-1.7Z" />
);
const Person = ({ x, y, r = 15, fill = V3, skin = W }: { x: number; y: number; r?: number; fill?: string; skin?: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={r} fill={fill} />
    <circle cy={-r * 0.2} r={r * 0.34} fill={skin} />
    <path d={`M${-r * 0.58} ${r * 0.62}a${r * 0.6} ${r * 0.52} 0 0 1 ${r * 1.16} 0a${r} ${r} 0 0 1 ${-r * 1.16} 0Z`} fill={skin} />
  </g>
);
const Tick = ({ x, y, className, color = W, w = 3 }: { x: number; y: number; className?: string; color?: string; w?: number }) => (
  <path className={className} pathLength={1} d={`M${x - 5} ${y}l3.6 3.8 7-8`} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
);

const DRAWINGS = {
  /** Nobody is waiting: the bell hangs still, and stirs now and then. */
  bell: (
    <>
      <ellipse cx="110" cy="130" rx="46" ry="5" fill={T} />
      <g className="p-sway" style={{ transformOrigin: '110px 26px' }}>
        <path d="M110 22v10" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <circle cx="110" cy="106" r="9" fill={SUN} className="p-clap" style={{ transformOrigin: '110px 60px' }} />
        <path d="M110 30c-19 0-31 14-31 33v14c0 8-4 13-9 18-3 3-1 9 4 9h72c5 0 7-6 4-9-5-5-9-10-9-18V63c0-19-12-33-31-33Z" fill={V} />
        <path d="M92 48c-4 5-6 10-6 17v8" stroke={V3} strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M71 95h78" stroke={INK} strokeOpacity=".18" strokeWidth="5" strokeLinecap="round" />
      </g>
      <path className="p-hum" d="M56 52c-6 8-8 18-6 28" stroke={V2} strokeWidth="4" strokeLinecap="round" fill="none" />
      <path className="p-hum" d="M164 52c6 8 8 18 6 28" stroke={V2} strokeWidth="4" strokeLinecap="round" fill="none" />
    </>
  ),
  /** Everything on the list is done: the ticks draw themselves, one after the other. */
  list: (
    <>
      <ellipse cx="110" cy="136" rx="52" ry="5" fill={T} />
      <rect x="66" y="22" width="88" height="110" rx="12" fill={V} />
      <rect x="74" y="34" width="72" height="90" rx="6" fill={W} />
      <rect x="92" y="14" width="36" height="16" rx="8" fill={INK} /><circle cx="110" cy="22" r="3" fill={SUN} />
      {[54, 79, 104].map((y, i) => (
        <g key={y}>
          <circle cx="90" cy={y} r="8.5" fill={T} />
          <circle cx="90" cy={y} r="8.5" fill={OK} className={`p-pop p-d${i}`} style={{ transformOrigin: `90px ${y}px` }} />
          <Tick x={89} y={y} className={`p-draw p-d${i}`} w={2.6} />
          <rect x="105" y={y - 6} width={i === 1 ? 24 : 32} height="5" rx="2.5" fill={LINE} /><rect x="105" y={y + 3} width={i === 1 ? 30 : 20} height="4" rx="2" fill={T} />
        </g>
      ))}
    </>
  ),
  /** The inbox is empty: the last message drops in and the tray closes with a tick. */
  inbox: (
    <>
      <ellipse cx="110" cy="136" rx="62" ry="5" fill={T} />
      <path d="M56 84 70 50c1-3 4-5 7-5h66c3 0 6 2 7 5l14 34Z" fill={V3} />
      <g className="p-drop">
        <rect x="82" y="34" width="56" height="40" rx="6" fill={W} stroke={V} strokeWidth="3.5" />
        <path d="m84 38 26 19 26-19" fill="none" stroke={V} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
      </g>
      <path d="M56 84h30c3 0 5 2 6 5 2 7 9 12 18 12s16-5 18-12c1-3 3-5 6-5h30v36c0 7-5 12-12 12H68c-7 0-12-5-12-12Z" fill={V} />
      <g className="p-seal" style={{ transformOrigin: '160px 84px' }}><circle cx="160" cy="84" r="14" fill={OK} stroke={W} strokeWidth="4" /><Tick x={159} y={84} /></g>
    </>
  ),
  /** No conversation yet: one side writes, the other answers. */
  texts: (
    <>
      <ellipse cx="110" cy="136" rx="58" ry="5" fill={T} />
      <g className="p-say1" style={{ transformOrigin: '62px 78px' }}>
        <path d="M50 30h76c8 0 14 6 14 14v20c0 8-6 14-14 14H72L54 92V78h-4c-8 0-14-6-14-14V44c0-8 6-14 14-14Z" fill={V3} />
        <rect x="52" y="44" width="62" height="6" rx="3" fill={W} /><rect x="52" y="57" width="40" height="6" rx="3" fill={W} />
      </g>
      <g className="p-say2" style={{ transformOrigin: '164px 118px' }}>
        <path d="M104 72h62c8 0 14 6 14 14v18c0 8-6 14-14 14h-2v14l-18-14h-42c-8 0-14-6-14-14V86c0-8 6-14 14-14Z" fill={V} />
        {[120, 135, 150].map((x, i) => <circle key={x} cx={x} cy="95" r="5" fill={W} className={`p-dot p-d${i}`} style={{ transformOrigin: `${x}px 95px` }} />)}
      </g>
    </>
  ),
  /** No calls yet: a phone that rings out into the room. */
  phone: (
    <>
      <ellipse cx="110" cy="136" rx="46" ry="5" fill={T} />
      {[0, 1, 2].map((i) => <circle key={i} cx="110" cy="72" r="34" fill="none" stroke={V2} strokeWidth="3" className={`p-ring p-d${i}`} style={{ transformOrigin: '110px 72px' }} />)}
      <circle cx="110" cy="72" r="36" fill={V} />
      <g className="p-buzz" style={{ transformOrigin: '110px 72px' }}><Handset x={91} y={53} s={1} fill={W} /></g>
      <circle cx="138" cy="46" r="8" fill={SUN} stroke={W} strokeWidth="4" />
    </>
  ),
  /** No leads yet: cards of people come out of a sheet. */
  leads: (
    <>
      <ellipse cx="110" cy="138" rx="62" ry="5" fill={T} />
      <rect x="52" y="28" width="116" height="40" rx="10" fill={T} /><rect x="60" y="40" width="100" height="40" rx="10" fill={V3} className="p-card2" />
      <g className="p-card">
        <rect x="44" y="60" width="132" height="66" rx="12" fill={W} stroke={V} strokeWidth="3.5" />
        <Person x={74} y={93} r={18} fill={V} />
        <rect x="102" y="80" width="54" height="7" rx="3.5" fill={INK} /><rect x="102" y="94" width="38" height="6" rx="3" fill={LINE} />
        <rect x="102" y="107" width="26" height="6" rx="3" fill={LINE} />
        <g className="p-seal" style={{ transformOrigin: '166px 66px' }}><circle cx="166" cy="66" r="13" fill={SUN} stroke={W} strokeWidth="4" /><path d="M166 60v12M160 66h12" stroke={W} strokeWidth="3" strokeLinecap="round" /></g>
      </g>
    </>
  ),
  /** No numbers to report yet: the bars grow and the line follows. */
  chart: (
    <>
      <ellipse cx="110" cy="138" rx="66" ry="4" fill={T} />
      <rect x="42" y="18" width="136" height="112" rx="12" fill={W} stroke={LINE} strokeWidth="3" />
      {[[58, 34], [82, 50], [106, 42], [130, 64], [154, 78]].map(([x, h], i) => <rect key={x} x={x - 7} y={118 - h} width="14" height={h} rx="4" fill={i === 4 ? V : V3} className={`p-grow p-d${i}`} style={{ transformOrigin: `${x}px 118px` }} />)}
      <path className="p-line" pathLength={1} d="M58 76 82 58l24 8 24-26 24-12" fill="none" stroke={SUN} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  /** No phone number yet: the keys light up as a number is dialed. */
  keys: (
    <>
      <ellipse cx="110" cy="142" rx="44" ry="4" fill={T} />
      <rect x="70" y="8" width="80" height="130" rx="14" fill={INK} /><rect x="76" y="16" width="68" height="114" rx="9" fill={W} />
      <rect x="84" y="25" width="52" height="16" rx="5" fill={T} />
      <rect x="89" y="31" width="42" height="4" rx="2" fill={V} className="p-type" style={{ transformOrigin: '89px 33px' }} />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const x = 92 + (i % 3) * 18, y = 55 + Math.floor(i / 3) * 18; const at = [4, 0, 8, 2, 6].indexOf(i); return <g key={i}><circle cx={x} cy={y} r="6.5" fill={T} />{at >= 0 && <circle cx={x} cy={y} r="6.5" fill={V} className={`p-key p-d${at}`} />}</g>; })}
      <rect x="92" y="107" width="36" height="14" rx="7" fill={OK} />
    </>
  ),
  /** The dialer has nobody left: every person was reached. */
  queue: (
    <>
      <ellipse cx="110" cy="128" rx="72" ry="5" fill={T} />
      <path d="M38 98h144" stroke={LINE} strokeWidth="4" strokeLinecap="round" />
      <path className="p-line" pathLength={1} d="M38 98h144" stroke={V} strokeWidth="4" strokeLinecap="round" fill="none" />
      {[54, 92, 130, 168].map((x, i) => (
        <g key={x}><g className={`p-hop p-d${i}`} style={{ transformOrigin: `${x}px 98px` }}><Person x={x} y={78} r={16} fill={i % 2 ? V2 : V} /></g>
          <circle cx={x} cy="98" r="7" fill={W} stroke={LINE} strokeWidth="3" /><circle cx={x} cy="98" r="7.5" fill={OK} className={`p-pop p-d${i}`} style={{ transformOrigin: `${x}px 98px` }} /><Tick x={x - 0.6} y={98} w={2} className={`p-draw p-d${i}`} /></g>
      ))}
      <g className="p-buzz" style={{ transformOrigin: '110px 34px' }}><circle cx="110" cy="34" r="19" fill={SUN} /><Handset x={99.5} y={23.5} s={0.56} fill={W} /></g>
    </>
  ),
  /** A team: one lead, calls going out to everyone. */
  team: (
    <>
      <ellipse cx="110" cy="138" rx="66" ry="5" fill={T} />
      <path d="M110 52 52 98M110 52v52M110 52l58 46" stroke={LINE} strokeWidth="4" strokeLinecap="round" />
      <path className="p-send p-d0" pathLength={1} d="M110 52 52 98" stroke={V} strokeWidth="4" strokeLinecap="round" /><path className="p-send p-d1" pathLength={1} d="M110 52v52" stroke={V} strokeWidth="4" strokeLinecap="round" /><path className="p-send p-d2" pathLength={1} d="m110 52 58 46" stroke={V} strokeWidth="4" strokeLinecap="round" />
      <Person x={110} y={42} r={25} fill={V} />
      <g className="p-hop p-d0" style={{ transformOrigin: '52px 102px' }}><Person x={52} y={102} r={19} fill={V2} /></g>
      <g className="p-hop p-d1" style={{ transformOrigin: '110px 110px' }}><Person x={110} y={110} r={19} fill={SUN} /></g>
      <g className="p-hop p-d2" style={{ transformOrigin: '168px 102px' }}><Person x={168} y={102} r={19} fill={V2} /></g>
    </>
  ),
  /** The receptionist: it listens, then answers. */
  desk: (
    <>
      <ellipse cx="110" cy="138" rx="60" ry="5" fill={T} />
      <circle cx="82" cy="76" r="46" fill={V3} />
      <path d="M46 78a36 36 0 0 1 72 0" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <circle cx="82" cy="80" r="27" fill={W} /><circle cx="73" cy="78" r="3.4" fill={INK} className="p-blink" style={{ transformOrigin: '73px 78px' }} /><circle cx="91" cy="78" r="3.4" fill={INK} className="p-blink" style={{ transformOrigin: '91px 78px' }} /><path d="M75 89c4 4 10 4 14 0" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />
      <rect x="38" y="72" width="16" height="26" rx="8" fill={V} /><rect x="110" y="72" width="16" height="26" rx="8" fill={V} />
      <path d="M118 98c0 13-10 18-24 18" fill="none" stroke={V} strokeWidth="4" strokeLinecap="round" /><circle cx="93" cy="116" r="5" fill={SUN} />
      <path d="M144 34h38c7 0 12 5 12 12v22c0 7-5 12-12 12h-28l-14 11V46c0-7 3-12 4-12Z" fill={V} />
      {[153, 162, 171, 180].map((x, i) => <rect key={x} x={x - 2.5} y={[50, 45, 48, 52][i]} width="5" height={[14, 24, 18, 10][i]} rx="2.5" fill={W} className={`p-talk p-d${i}`} style={{ transformOrigin: `${x}px 57px` }} />)}
    </>
  ),
  /** Bring a file: the sheet goes up into the app. */
  upload: (
    <>
      <ellipse cx="110" cy="138" rx="52" ry="5" fill={T} />
      <g className="p-lift">
        <path d="M80 14h42l22 22v64c0 5-4 9-9 9H80c-5 0-9-4-9-9V23c0-5 4-9 9-9Z" fill={W} stroke={V} strokeWidth="3.5" strokeLinejoin="round" /><path d="M121 15v21h22" fill={V3} stroke={V} strokeWidth="3.5" strokeLinejoin="round" />
        {[50, 64, 78].map((y) => <g key={y}><rect x="83" y={y} width="14" height="7" rx="2" fill={V3} /><rect x="102" y={y} width="30" height="7" rx="2" fill={T} /></g>)}
      </g>
      <path d="M56 104v16c0 7 5 12 12 12h84c7 0 12-5 12-12v-16" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <g className="p-rise"><circle cx="110" cy="106" r="15" fill={V} stroke={W} strokeWidth="4" /><path d="M110 113V99m-6 6 6-6 6 6" fill="none" stroke={W} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></g>
    </>
  ),
  /** Nothing matches: the glass goes over the names. */
  search: (
    <>
      <ellipse cx="110" cy="138" rx="58" ry="5" fill={T} />
      <rect x="50" y="22" width="120" height="104" rx="12" fill={W} stroke={LINE} strokeWidth="3" />
      {[44, 74, 104].map((y) => <g key={y}><circle cx="72" cy={y} r="9" fill={T} /><rect x="90" y={y - 7} width="52" height="5" rx="2.5" fill={LINE} /><rect x="90" y={y + 3} width="34" height="4" rx="2" fill={T} /></g>)}
      <g className="p-look"><circle cx="112" cy="70" r="22" fill="#efecfe" fillOpacity=".72" stroke={V} strokeWidth="6" /><path d="m129 87 17 17" stroke={V} strokeWidth="9" strokeLinecap="round" /></g>
    </>
  ),
} satisfies Record<string, ReactNode>;

export type PicName = keyof typeof DRAWINGS;

export function Pic({ name, width = 200 }: { name: PicName; width?: number }) {
  return <svg className="pic" viewBox="0 0 220 150" width={width} height={(width * 150) / 220} aria-hidden="true" focusable="false">{DRAWINGS[name]}</svg>;
}
