/**
 * The one list of every page in the app.
 *
 * The sidebar, the tabs under a page title, the breadcrumb, Ctrl/Cmd+K search,
 * the shortcut sheet and the mobile menu are all built from this file.
 * Adding a feature = one entry here plus one page file.
 *
 * Rules:
 * - Places are fixed (see PLACES). A new feature is a tab, a column, a filter,
 *   a drawer or a setting. It is never a new sidebar item.
 * - At most 5 tabs in a place. Settings is the only exception.
 * - `status: 'soon'` keeps a page out of every menu until it has real data.
 */
import {
  Bot, ChartColumn, Hash, History, House, Inbox, ListChecks, MessageSquareText, Phone, CreditCard,
  Settings, Upload, Users, UsersRound, type LucideIcon,
} from 'lucide-react';

export type Role = 'rep' | 'manager' | 'admin';
export type Feature = 'receptionist';
export type PlaceId = 'home' | 'dialer' | 'inbox' | 'texts' | 'people' | 'receptionist' | 'calls' | 'reports' | 'team' | 'numbers' | 'settings';

/** The headings in the side menu: what you do, what works for you, what came of it, how it is set up. */
export type Group = 'Calling' | 'AI' | 'Results' | 'Setup';
/** `more` keeps a place out of the phone bar; it is under More there. */
/** A line under a place in the side menu. It opens a page, or the place with one thing already done (`act`). */
export interface SubLink { label: string; href: string; act?: string }
export interface Place { id: PlaceId; label: string; icon: LucideIcon; group?: Group; more?: boolean; sub?: SubLink[] }

export interface NavPage {
  place: PlaceId;
  /** Name in the tab row and in search. */
  label: string;
  href: string;
  icon: LucideIcon;
  /** Lowest role that sees it. Reps see what they need to call; managers also see Team; admins also see billing and members. */
  role: Role;
  /** 'live' is in menus. 'soon' is planned and hidden everywhere. */
  status: 'live' | 'soon';
  /** Keys pressed one after another, e.g. ['g', 'h']. */
  shortcut?: [string, string];
  /** A page reached from another page (not a tab). The breadcrumb shows the parent. */
  parent?: string;
  /** Shown only to accounts that have this switched on (it costs money per use, or is opening account by account). */
  feature?: Feature;
  /** Extra words for search. */
  keywords?: string;
}

export const PLACES: Place[] = [
  { id: 'home', label: 'Home', icon: House },
  { id: 'dialer', label: 'Dialer', icon: Phone, group: 'Calling', sub: [
    { label: 'Power dialer', href: '/v2/dialer', act: 'dialer:power' },
    { label: 'Parallel dialer', href: '/v2/dialer', act: 'dialer:parallel' },
    { label: 'Call one number', href: '/v2/dialer', act: 'dialer:one' },
  ] },
  { id: 'inbox', label: 'Inbox', icon: Inbox, group: 'Calling', sub: [
    { label: 'Waiting for you', href: '/v2/inbox', act: 'inbox:waiting' },
    { label: 'Voicemail', href: '/v2/inbox', act: 'inbox:voicemail' },
    { label: 'Missed calls', href: '/v2/inbox', act: 'inbox:missed' },
  ] },
  { id: 'texts', label: 'Texts', icon: MessageSquareText, group: 'Calling', sub: [{ label: 'Conversations', href: '/v2/texts' }, { label: 'Setup', href: '/v2/settings/texting' }] },
  { id: 'people', label: 'Leads', icon: Users, group: 'Calling', sub: [{ label: 'All leads', href: '/v2/leads' }, { label: 'Import leads', href: '/v2/leads/import' }] },
  { id: 'receptionist', label: 'Receptionist', icon: Bot, group: 'AI', more: true },
  { id: 'calls', label: 'Calls', icon: History, group: 'Results', more: true, sub: [{ label: 'All calls', href: '/v2/calls', act: 'calls:all' }, { label: 'Recordings', href: '/v2/calls', act: 'calls:recorded' }] },
  { id: 'reports', label: 'Reports', icon: ChartColumn, group: 'Results', more: true },
  { id: 'team', label: 'Team', icon: UsersRound, group: 'Results', more: true },
  { id: 'numbers', label: 'Numbers', icon: Hash, group: 'Setup', more: true, sub: [{ label: 'Your numbers', href: '/v2/numbers' }, { label: 'Get a number', href: '/v2/numbers', act: 'numbers:get' }] },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Setup', more: true, sub: [{ label: 'General', href: '/v2/settings' }, { label: 'Plan and billing', href: '/v2/billing' }] },
];

export const PAGES: NavPage[] = [
  { place: 'home', label: 'Home', href: '/v2', icon: House, role: 'rep', status: 'live', shortcut: ['g', 'h'], keywords: 'today dashboard' },
  { place: 'dialer', label: 'Dialer', href: '/v2/dialer', icon: Phone, role: 'rep', status: 'live', shortcut: ['g', 'd'], keywords: 'call power dial keypad' },
  { place: 'inbox', label: 'Inbox', href: '/v2/inbox', icon: Inbox, role: 'rep', status: 'live', shortcut: ['g', 'i'], keywords: 'missed voicemail call back' },

  { place: 'texts', label: 'Conversations', href: '/v2/texts', icon: MessageSquareText, role: 'rep', status: 'live', shortcut: ['g', 't'], keywords: 'sms messages text texting' },
  { place: 'texts', label: 'Setup', href: '/v2/settings/texting', icon: MessageSquareText, role: 'rep', status: 'live', keywords: 'sms registration 10dlc messaging texting business' },

  { place: 'people', label: 'Leads', href: '/v2/leads', icon: Users, role: 'rep', status: 'live', shortcut: ['g', 'p'], keywords: 'contacts people list' },
  { place: 'people', label: 'Sequences', href: '/v2/sequences', icon: ListChecks, role: 'rep', status: 'soon' },
  { place: 'people', label: 'Import leads', href: '/v2/leads/import', icon: Upload, role: 'rep', status: 'live', parent: '/v2/leads', keywords: 'csv upload spreadsheet' },

  { place: 'receptionist', label: 'Receptionist', href: '/v2/receptionist', icon: Bot, role: 'rep', status: 'live', feature: 'receptionist', shortcut: ['g', 'a'], keywords: 'ai agent assistant answer missed calls message voicemail' },

  { place: 'calls', label: 'Calls', href: '/v2/calls', icon: History, role: 'rep', status: 'live', shortcut: ['g', 'c'], keywords: 'activity history recordings calls' },
  { place: 'reports', label: 'Reports', href: '/v2/reports', icon: ChartColumn, role: 'rep', status: 'live', shortcut: ['g', 'r'], keywords: 'analytics numbers results' },

  { place: 'team', label: 'Coaching', href: '/v2/team', icon: UsersRound, role: 'manager', status: 'soon' },

  { place: 'settings', label: 'General', href: '/v2/settings', icon: Settings, role: 'rep', status: 'live', shortcut: ['g', 's'], keywords: 'profile recording forwarding noise' },
  { place: 'numbers', label: 'Numbers', href: '/v2/numbers', icon: Hash, role: 'rep', status: 'live', shortcut: ['g', 'n'], keywords: 'phone number buy caller id' },
  { place: 'settings', label: 'Plan and billing', href: '/v2/billing', icon: CreditCard, role: 'admin', status: 'live', keywords: 'subscription invoice payment' },
];

const RANK: Record<Role, number> = { rep: 0, manager: 1, admin: 2 };

/** Pages this role can open and that are ready. */
export function pagesFor(role: Role, features: readonly Feature[] = []): NavPage[] {
  return PAGES.filter((p) => p.status === 'live' && RANK[role] >= RANK[p.role] && (!p.feature || features.includes(p.feature)));
}

/** The tab row of a place: its ready pages that are not sub-pages. */
export function tabsFor(place: PlaceId, role: Role, features: readonly Feature[] = []): NavPage[] {
  return pagesFor(role, features).filter((p) => p.place === place && !p.parent);
}

/** Sidebar entries: a place appears only when it has at least one ready page. It opens its first tab. */
export function placesFor(role: Role, features: readonly Feature[] = []): Array<Place & { href: string }> {
  return PLACES.flatMap((place) => {
    const first = tabsFor(place.id, role, features)[0];
    const open = new Set(pagesFor(role, features).map((p) => p.href));
    return first ? [{ ...place, href: first.href, sub: place.sub?.filter((l) => open.has(l.href)) }] : [];
  });
}

/** The registry entry for an address: exact match first, then the longest page it sits under. */
export function findPage(pathname: string): NavPage | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  const exact = PAGES.find((p) => p.href === path);
  if (exact) return exact;
  return PAGES
    .filter((p) => p.href !== '/v2' && path.startsWith(`${p.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0] ?? null;
}

/** Title parts for the top bar: the place, then the parent page when the page is a sub-page. */
export function crumbsFor(pathname: string): { place: Place; parent: NavPage | null; page: NavPage } | null {
  const page = findPage(pathname);
  if (!page) return null;
  const place = PLACES.find((p) => p.id === page.place)!;
  const parent = page.parent ? PAGES.find((p) => p.href === page.parent) ?? null : null;
  return { place, parent, page };
}

/** Problems in the registry itself. Empty when it follows the rules above. Checked by a test. */
export function registryProblems(): string[] {
  const problems: string[] = [];
  const hrefs = new Set<string>();
  const keys = new Set<string>();
  for (const p of PAGES) {
    if (hrefs.has(p.href)) problems.push(`Two pages share ${p.href}`);
    hrefs.add(p.href);
    if (!PLACES.some((pl) => pl.id === p.place)) problems.push(`${p.href} is in an unknown place`);
    if (p.parent && !PAGES.some((q) => q.href === p.parent)) problems.push(`${p.href} has a missing parent`);
    if (p.shortcut) {
      const k = p.shortcut.join(' ');
      if (keys.has(k)) problems.push(`Two pages share the shortcut ${k}`);
      keys.add(k);
    }
  }
  for (const place of PLACES) {
    for (const link of place.sub ?? []) {
      const page = PAGES.find((p) => p.href === link.href);
      if (!page) problems.push(`${place.label}, ${link.label} opens a page that does not exist`);
      else if (page.place !== place.id && page.parent === undefined) problems.push(`${place.label}, ${link.label} opens a page of another place`);
      if (link.act && !link.act.startsWith(`${place.id}:`)) problems.push(`${place.label}, ${link.label} has an action for another place`);
    }
    const tabs = PAGES.filter((p) => p.place === place.id && !p.parent);
    if (place.id !== 'settings' && tabs.length > 5) problems.push(`${place.label} has more than 5 tabs`);
  }
  return problems;
}
