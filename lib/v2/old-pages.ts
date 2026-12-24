/** The old app's addresses and the page that does the same job now. Bookmarks, notifications and old emails keep working. No network here. */
const NOW: Array<[old: string, now: string]> = [
  ['/dashboard/integrations', '/v2/settings'],
  ['/dashboard', '/v2'],
  ['/workspace', '/v2'],
  ['/dialer', '/v2/dialer'],
  ['/incoming', '/v2/inbox'],
  ['/inbound', '/v2/inbox'],
  ['/live-floor', '/v2/inbox'],
  ['/leads', '/v2/leads'],
  ['/sequences', '/v2/leads'],
  ['/calls', '/v2/calls'],
  ['/call-logs', '/v2/calls'],
  ['/recordings', '/v2/calls'],
  ['/coaching', '/v2/calls'],
  ['/analytics', '/v2/reports'],
  ['/leaderboard', '/v2/reports'],
  ['/team', '/v2/team'],
  ['/numbers', '/v2/numbers'],
  ['/my-numbers', '/v2/numbers'],
  ['/settings', '/v2/settings'],
];
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Where an old address leads now, or null when the address is not an old one. */
export function pageNow(path: string): string | null {
  // A printed receipt has no other page yet.
  if (path === '/billing') return '/v2/billing';
  const found = NOW.find(([old]) => path === old || path.startsWith(`${old}/`));
  if (!found) return null;
  const [old, now] = found;
  const id = path.slice(old.length + 1);
  return old === '/recordings' && ID.test(id) ? `${now}?call=${id}` : now;
}
