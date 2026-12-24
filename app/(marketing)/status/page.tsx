import type { Metadata } from 'next';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { Band, Site, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: { absolute: 'GrowthDialer status' },
  description:
    'Current operational status for the GrowthDialer web app, dialer, call notes, and AI Receptionist.',
  alternates: { canonical: `${MARKETING_SITE}/status` },
});

/** Kept by hand: when something breaks, change its line here and say what happened. */
const PROBLEM: string | null = null;
const PARTS = [
  { name: 'App', note: 'Signing in, leads and call history' },
  { name: 'Outgoing calls', note: 'The dialer in your browser' },
  { name: 'Incoming calls', note: 'Ringing, voicemail and the AI Receptionist' },
  { name: 'Call notes', note: 'Recordings, transcripts and summaries' },
  { name: 'Website', note: 'growthdialer.com' },
];

export default function StatusPage() {
  return (
    <Site>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'GrowthDialer status', url: `${MARKETING_SITE}/status` }} />
      <Top cta={false} title={PROBLEM ?? 'No known problems'} lede="We write here when something is broken for customers. This page is updated by a person, not by a robot, so if you see something first, please tell us." second={{ label: 'Report a problem', href: '/contact-sales' }} />
      <Band>
        <ul>
          {PARTS.map((p) => (
            <li key={p.name} className="grid gap-x-8 gap-y-1 border-t border-[#e4e4ec] py-5 sm:grid-cols-[180px_1fr_auto] sm:items-center">
              <b className="text-[1.125rem] font-semibold">{p.name}</b>
              <span className="text-[#565664]">{p.note}</span>
              <span className="inline-flex items-center gap-2 font-medium text-[#0c7a55]"><i className="h-2.5 w-2.5 rounded-full bg-[#3dd68c]" />No known problems</span>
            </li>
          ))}
        </ul>
      </Band>
    </Site>
  );
}
