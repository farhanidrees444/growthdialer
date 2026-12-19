/**
 * Admin panel navigation and the fixed note sections. Paths are always
 * /admin/... — on admin.growthdialer.com the proxy maps "/x" to "/admin/x",
 * and "/admin/x" passes through unchanged, so these work on both hosts.
 */

export interface AdminSection {
  href: string;
  label: string;
  /** Short label for the compact nav. */
  short?: string;
  /** Keywords for the command palette. */
  keywords?: string;
}

export const ADMIN_SECTIONS: AdminSection[] = [
  { href: '/admin', label: 'Overview', keywords: 'home founder money usage ops' },
  { href: '/admin/marketing', label: 'Marketing funnel', short: 'Marketing', keywords: 'visitors signups funnel utm' },
  { href: '/admin/acquisition', label: 'Acquisition', keywords: 'signups leads inbox' },
  { href: '/admin/kpis', label: 'KPIs', keywords: 'mrr arr arpa churn trial activation' },
  { href: '/admin/customers', label: 'Customers', keywords: 'delivery accounts health' },
  { href: '/admin/knowledge', label: 'Knowledge base', short: 'Knowledge', keywords: 'kb docs faq pricing' },
  { href: '/admin/content', label: 'Content', keywords: 'blog seo compare' },
  { href: '/admin/reminders', label: 'Reminders', keywords: 'meetings tasks snooze' },
  { href: '/admin/social', label: 'Social media', short: 'Social', keywords: 'linkedin twitter youtube' },
  { href: '/admin/outbound', label: 'Outbound', keywords: 'cold email calling' },
  { href: '/admin/growth', label: 'Personal development', short: 'Growth', keywords: 'learning habits' },
  { href: '/admin/management', label: 'Management', keywords: 'admins env links expenses settings' },
];

/** Which nav item is active for a pathname (on either host). */
export function activeSection(pathname: string): string {
  const p = pathname.startsWith('/admin') ? pathname : `/admin${pathname === '/' ? '' : pathname}`;
  let best = '/admin';
  for (const s of ADMIN_SECTIONS) {
    if (s.href === '/admin') continue;
    if ((p === s.href || p.startsWith(`${s.href}/`)) && s.href.length > best.length) best = s.href;
  }
  return best;
}

export type SectionFolderSlug = 'social-media' | 'outbound' | 'personal-development';

export interface SectionFolderDef {
  name: string;
  position: number;
  /** Suggested first checklist (markdown); only saved when the founder clicks "Start checklist". */
  starter: { title: string; body: string };
}

export const SECTION_FOLDERS: Record<SectionFolderSlug, SectionFolderDef> = {
  'social-media': {
    name: 'Social media',
    position: 100,
    starter: {
      title: 'Weekly social checklist',
      body: [
        '## Every week',
        '- [ ] 3 LinkedIn posts (1 customer result, 1 how-to, 1 founder story)',
        '- [ ] 1 short demo clip of a real dialer feature',
        '- [ ] Reply to every comment within 24h',
        '- [ ] Repurpose the best post into X / Threads',
        '',
        '## Monthly',
        '- [ ] Review which posts brought signups (UTM source = social)',
        '- [ ] Refresh profile banners with the current offer',
      ].join('\n'),
    },
  },
  outbound: {
    name: 'Outbound',
    position: 110,
    starter: {
      title: 'Outbound checklist',
      body: [
        '## ICP',
        '- SDR teams of 2–20 reps, B2B, calling US numbers',
        '',
        '## Daily',
        '- [ ] 50 new contacts researched',
        '- [ ] 1 hour of calls using GrowthDialer itself',
        '- [ ] Follow-ups for yesterday\'s replies',
        '',
        '## Weekly',
        '- [ ] Check email deliverability and bounce rate',
        '- [ ] Review reply rate per sequence step; rewrite the weakest step',
      ].join('\n'),
    },
  },
  'personal-development': {
    name: 'Personal development',
    position: 120,
    starter: {
      title: 'Founder focus',
      body: [
        '## This quarter',
        '- Goal: ',
        '- One skill to build: ',
        '',
        '## Weekly review',
        '- [ ] What moved MRR this week?',
        '- [ ] What will I stop doing?',
        '- [ ] One book chapter / course module',
      ].join('\n'),
    },
  },
};
