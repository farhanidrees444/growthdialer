import type { SupabaseClient } from '@supabase/supabase-js';
import {
  filterTimezoneSafeLeads,
  requiresTimezonePostFilter,
} from './queue-timezone';

export type DialerQueueTab = 'queue' | 'hot' | 'callbacks';
export type DialerQueueSort = 'priority' | 'recent' | 'az' | 'tz_safe';

export interface DialerQueueFilters {
  hasPhone?: boolean;
  hot?: boolean;
  callbacks?: boolean;
  hasNotes?: boolean;
  recentlyContacted?: boolean;
  tzSafe?: boolean;
}

export interface DialerQueueConfig {
  tab?: DialerQueueTab;
  sort?: DialerQueueSort;
  search?: string;
  filters?: DialerQueueFilters;
  excludeIds?: string[];
  /** Call only these leads. Set when the user ticked leads; an empty list means nobody. */
  onlyIds?: string[];
  limit?: number;
  offset?: number;
}

export const DEFAULT_QUEUE_FILTERS: DialerQueueFilters = {
  hasPhone: true,
};

export const LEAD_QUEUE_SELECT =
  'id, name, title, company, phone, email, status, ai_score, last_called_at, call_attempts, tags, notes, dnc, user_id';

/** People who said no, numbers that are wrong or unreadable, and people already booked are never dialed by a session. */
const TERMINAL_STATUSES = '("do_not_call","meeting_booked","not_interested","wrong_number","invalid_phone")';

export function normalizeQueueConfig(config: DialerQueueConfig = {}): Required<
  Pick<DialerQueueConfig, 'tab' | 'sort' | 'search' | 'filters' | 'excludeIds' | 'limit' | 'offset'>
> & Pick<DialerQueueConfig, 'onlyIds'> {
  return {
    onlyIds: config.onlyIds,
    tab: config.tab ?? 'queue',
    sort: config.sort ?? 'priority',
    search: config.search ?? '',
    filters: { ...DEFAULT_QUEUE_FILTERS, ...config.filters },
    excludeIds: config.excludeIds ?? [],
    limit: config.limit ?? 500,
    offset: config.offset ?? 0,
  };
}

export function buildDialerLeadsQuery(
  supabase: SupabaseClient,
  userId: string,
  rawConfig: DialerQueueConfig = {},
) {
  const { tab, sort, search, filters, excludeIds, onlyIds, limit, offset } = normalizeQueueConfig(rawConfig);

  let query = supabase
    .from('leads')
    .select(LEAD_QUEUE_SELECT)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .not('status', 'in', TERMINAL_STATUSES)
    .eq('dnc', false);

  if (tab === 'hot') {
    query = query.gte('ai_score', 70);
  } else if (tab === 'callbacks') {
    query = query.eq('status', 'callback');
  }

  if (filters.hasPhone) {
    query = query.not('phone', 'is', null).neq('phone', '');
  }
  if (filters.hot && tab !== 'hot') {
    query = query.gte('ai_score', 70);
  }
  if (filters.callbacks && tab !== 'callbacks') {
    query = query.eq('status', 'callback');
  }
  if (filters.hasNotes) {
    query = query.not('notes', 'is', null).neq('notes', '');
  }
  if (filters.recentlyContacted) {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    query = query.gte('last_called_at', sevenDaysAgo);
  }

  if (search) {
    query = query.or(
      `name.ilike.%${search}%,company.ilike.%${search}%,phone.ilike.%${search}%`,
    );
  }

  if (onlyIds) query = query.in('id', onlyIds);

  if (excludeIds.length > 0) {
    query = query.not('id', 'in', `(${excludeIds.map((id) => `"${id}"`).join(',')})`);
  }

  const effectiveSort = sort === 'tz_safe' ? 'priority' : sort;
  if (effectiveSort === 'priority') {
    query = query
      .order('ai_score', { ascending: false })
      .order('last_called_at', { ascending: true, nullsFirst: true });
  } else if (effectiveSort === 'recent') {
    query = query.order('last_called_at', { ascending: false, nullsFirst: false });
  } else if (effectiveSort === 'az') {
    query = query.order('name', { ascending: true });
  } else {
    query = query.order('ai_score', { ascending: false });
  }

  return query.range(offset, offset + limit - 1);
}

export function buildDialerQueueCountQuery(
  supabase: SupabaseClient,
  userId: string,
  rawConfig: DialerQueueConfig = {},
) {
  const { tab, search, filters, excludeIds, onlyIds } = normalizeQueueConfig({ ...rawConfig, limit: 1, offset: 0 });

  let query = supabase
    .from('leads')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('deleted_at', null)
    .not('status', 'in', TERMINAL_STATUSES)
    .eq('dnc', false);

  if (tab === 'hot') {
    query = query.gte('ai_score', 70);
  } else if (tab === 'callbacks') {
    query = query.eq('status', 'callback');
  }

  if (filters.hasPhone) {
    query = query.not('phone', 'is', null).neq('phone', '');
  }
  if (filters.hot && tab !== 'hot') {
    query = query.gte('ai_score', 70);
  }
  if (filters.callbacks && tab !== 'callbacks') {
    query = query.eq('status', 'callback');
  }
  if (filters.hasNotes) {
    query = query.not('notes', 'is', null).neq('notes', '');
  }
  if (filters.recentlyContacted) {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    query = query.gte('last_called_at', sevenDaysAgo);
  }

  if (search) {
    query = query.or(
      `name.ilike.%${search}%,company.ilike.%${search}%,phone.ilike.%${search}%`,
    );
  }

  if (onlyIds) query = query.in('id', onlyIds);

  if (excludeIds.length > 0) {
    query = query.not('id', 'in', `(${excludeIds.map((id) => `"${id}"`).join(',')})`);
  }

  return query;
}

const TZ_SCAN_BATCH = 50;
const TZ_SCAN_MAX = 2000;

type QueueLeadRow = { id: string; phone: string };

/** Fetch queue leads; applies timezone-safe post-filter when `filters.tzSafe` is set. */
export async function fetchDialerQueueLeads(
  supabase: SupabaseClient,
  userId: string,
  rawConfig: DialerQueueConfig = {},
) {
  const normalized = normalizeQueueConfig(rawConfig);

  if (!requiresTimezonePostFilter(normalized)) {
    return buildDialerLeadsQuery(supabase, userId, rawConfig);
  }

  const sqlConfig: DialerQueueConfig = {
    ...rawConfig,
    filters: { ...normalized.filters, tzSafe: false },
  };

  const collected: QueueLeadRow[] = [];
  let offset = normalized.offset;
  let scanned = 0;

  while (scanned < TZ_SCAN_MAX && collected.length < normalized.limit) {
    const { data, error } = await buildDialerLeadsQuery(supabase, userId, {
      ...sqlConfig,
      limit: TZ_SCAN_BATCH,
      offset,
    });
    if (error) return { data: null, error };
    if (!data?.length) break;

    for (const lead of filterTimezoneSafeLeads(data as QueueLeadRow[])) {
      collected.push(lead);
      if (collected.length >= normalized.limit) break;
    }

    offset += data.length;
    scanned += data.length;
    if (data.length < TZ_SCAN_BATCH) break;
  }

  return { data: collected.slice(0, normalized.limit), error: null };
}

/** Count queue leads; paginates with timezone post-filter when `filters.tzSafe` is set. */
export async function countDialerQueueLeads(
  supabase: SupabaseClient,
  userId: string,
  rawConfig: DialerQueueConfig = {},
): Promise<{ count: number; error: Error | null }> {
  const normalized = normalizeQueueConfig({ ...rawConfig, limit: 1, offset: 0 });

  if (!requiresTimezonePostFilter(normalized)) {
    const result = await buildDialerQueueCountQuery(supabase, userId, rawConfig);
    if (result.error) return { count: 0, error: result.error };
    return { count: result.count ?? 0, error: null };
  }

  const sqlConfig: DialerQueueConfig = {
    ...rawConfig,
    filters: { ...normalized.filters, tzSafe: false },
  };

  let total = 0;
  let offset = 0;
  let scanned = 0;

  while (scanned < TZ_SCAN_MAX) {
    const { data, error } = await buildDialerLeadsQuery(supabase, userId, {
      ...sqlConfig,
      limit: TZ_SCAN_BATCH,
      offset,
    });
    if (error) return { count: 0, error };
    if (!data?.length) break;

    total += filterTimezoneSafeLeads(data as QueueLeadRow[]).length;
    offset += data.length;
    scanned += data.length;
    if (data.length < TZ_SCAN_BATCH) break;
  }

  return { count: total, error: null };
}

export async function fetchDialerQueueCounts(
  supabase: SupabaseClient,
  userId: string,
) {
  const base = () =>
    supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('deleted_at', null)
      .not('status', 'in', TERMINAL_STATUSES)
      .eq('dnc', false)
      .not('phone', 'is', null)
      .neq('phone', '');

  const [{ count: hotCount }, { count: callbackCount }, { count: totalCount }] = await Promise.all([
    base().gte('ai_score', 70),
    supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('deleted_at', null)
      .eq('status', 'callback'),
    base(),
  ]);

  return {
    queue: totalCount ?? 0,
    hot: hotCount ?? 0,
    callbacks: callbackCount ?? 0,
  };
}
