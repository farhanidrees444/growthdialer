/**
 * Founder Console navigation and the fixed note sections.
 * Pure data + logic (no imports) so it is unit tested.
 */

export type SectionGroup = 'Run' | 'Grow' | 'Build' | 'Founder';

export interface ConsoleSection {
  href: string;
  label: string;
  group: SectionGroup;
  /** lucide-react icon name, resolved in the nav component. */
  icon: string;
  /** Keywords for the command palette. */
  keywords?: string;
}

export const SECTIONS: ConsoleSection[] = [
  { href: '/overview', label: 'Overview', group: 'Run', icon: 'LayoutDashboard', keywords: 'home today money usage ops' },
  { href: '/kpis', label: 'KPIs', group: 'Run', icon: 'Gauge', keywords: 'mrr arr arpa churn trial activation stats' },
  { href: '/customers', label: 'Customers', group: 'Run', icon: 'Users', keywords: 'delivery accounts health' },
  { href: '/updates', label: 'Product updates', group: 'Run', icon: 'Rocket', keywords: 'deploys releases features roadmap' },
  { href: '/marketing', label: 'Marketing funnel', group: 'Grow', icon: 'Filter', keywords: 'visitors signups funnel activation' },
  { href: '/acquisition', label: 'Acquisition', group: 'Grow', icon: 'Inbox', keywords: 'signups leads inbox utm' },
  { href: '/content', label: 'Content', group: 'Grow', icon: 'FileText', keywords: 'blog seo compare pages' },
  { href: '/social', label: 'Social media', group: 'Grow', icon: 'Megaphone', keywords: 'linkedin twitter youtube posts' },
  { href: '/outbound', label: 'Outbound', group: 'Grow', icon: 'Send', keywords: 'cold email calling sequences' },
  { href: '/knowledge', label: 'Knowledge base', group: 'Build', icon: 'BookOpen', keywords: 'kb docs sop faq pricing' },
  { href: '/team', label: 'AI Team', group: 'Build', icon: 'Bot', keywords: 'agents mark paul jake ava finn suggestions inbox' },
  { href: '/decide', label: 'Decisions', group: 'Build', icon: 'Inbox', keywords: 'approve reject cards agents' },
  { href: '/reminders', label: 'Reminders', group: 'Founder', icon: 'Bell', keywords: 'meetings tasks snooze todo' },
  { href: '/growth', label: 'Personal development', group: 'Founder', icon: 'Sprout', keywords: 'learning habits goals' },
  { href: '/management', label: 'Management', group: 'Founder', icon: 'Settings2', keywords: 'env links expenses vendors profit' },
  { href: '/security', label: 'Security', group: 'Founder', icon: 'ShieldCheck', keywords: 'password authenticator recovery codes sign out' },
];

export const SECTION_GROUPS: SectionGroup[] = ['Run', 'Grow', 'Build', 'Founder'];

/**
 * Top section nav (black bar) with dropdowns. `match` lists the path
 * prefixes that light the item up.
 */
export interface NavMenu {
  label: string;
  href: string;
  match: string[];
  items?: { label: string; href: string }[];
}

export const NAV_MENUS: NavMenu[] = [
  {
    label: 'Marketing funnel',
    href: '/marketing',
    match: ['/marketing'],
    items: [
      { label: 'Funnel', href: '/marketing' },
      { label: 'Weak steps', href: '/marketing#funnel' },
    ],
  },
  {
    label: 'Acquisition',
    href: '/acquisition',
    match: ['/acquisition'],
    items: [
      { label: 'Signups', href: '/acquisition' },
      { label: 'Website leads inbox', href: '/acquisition#leads' },
    ],
  },
  {
    label: 'KPIs',
    href: '/kpis',
    match: ['/kpis'],
    items: [
      { label: 'All KPIs', href: '/kpis' },
      { label: 'Churn', href: '/kpis#churn' },
    ],
  },
  {
    label: 'Delivery',
    href: '/customers',
    match: ['/customers'],
    items: [
      { label: 'Customers with a plan', href: '/customers' },
      { label: 'All signups', href: '/customers?scope=all' },
      { label: 'Paying', href: '/customers?scope=all&segment=paying' },
      { label: 'Trialing', href: '/customers?scope=all&segment=trialing' },
      { label: 'At risk', href: '/customers?health=at_risk' },
    ],
  },
  {
    label: 'Knowledge base',
    href: '/knowledge',
    match: ['/knowledge'],
    items: [
      { label: 'All docs', href: '/knowledge' },
      { label: 'New doc', href: '/knowledge/new' },
    ],
  },
  { label: 'Social media', href: '/social', match: ['/social'] },
  {
    label: 'Stats',
    href: '/overview',
    match: ['/overview', '/updates'],
    items: [
      { label: 'Overview', href: '/overview' },
      { label: 'Money', href: '/overview#money' },
      { label: 'Usage', href: '/overview#usage' },
      { label: 'Product updates', href: '/updates' },
    ],
  },
  { label: 'Content', href: '/content', match: ['/content'] },
  { label: 'Outbound', href: '/outbound', match: ['/outbound'] },
  {
    label: 'AI Team',
    href: '/team',
    match: ['/team', '/decide'],
    items: [
      { label: 'Team', href: '/team' },
      { label: 'Org chart', href: '/team/org' },
      { label: 'Decision cards', href: '/decide' },
      { label: 'Mark · chief of staff', href: '/team/mark' },
      { label: 'Paul · tech support', href: '/team/paul' },
      { label: 'Jake · account manager', href: '/team/jake' },
      { label: 'Ava · marketing', href: '/team/ava' },
      { label: 'Finn · finance', href: '/team/finn' },
    ],
  },
  {
    label: 'Personal development',
    href: '/growth',
    match: ['/growth', '/reminders'],
    items: [
      { label: 'Goals and habits', href: '/growth' },
      { label: 'Reminders', href: '/reminders' },
    ],
  },
  {
    label: 'Management',
    href: '/management',
    match: ['/management', '/security'],
    items: [
      { label: 'Env, links, vendors', href: '/management' },
      { label: 'Expenses', href: '/management#expenses' },
      { label: 'Security', href: '/security' },
    ],
  },
];

/** The NAV_MENUS item lit for a pathname (longest matching prefix), or null. */
export function activeMenu(pathname: string): string | null {
  let best: string | null = null;
  let bestLen = 0;
  for (const m of NAV_MENUS) {
    for (const p of m.match) {
      if ((pathname === p || pathname.startsWith(`${p}/`)) && p.length > bestLen) {
        best = m.label;
        bestLen = p.length;
      }
    }
  }
  return best;
}

/** Which nav item is active for a pathname. Unknown paths fall back to /overview. */
export function activeSection(pathname: string): string {
  let best = '/overview';
  let bestLen = 0;
  for (const s of SECTIONS) {
    if ((pathname === s.href || pathname.startsWith(`${s.href}/`)) && s.href.length > bestLen) {
      best = s.href;
      bestLen = s.href.length;
    }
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
        "- [ ] Follow-ups for yesterday's replies",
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
