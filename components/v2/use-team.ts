'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PersonNumbers, TeamPerson, TeamRole } from '@/lib/v2/team';

export interface TeamData { me: string; role: TeamRole; owner: string; people: TeamPerson[]; seats: number; paid?: boolean; numbers: PersonNumbers[] }

/** The team, for its owner and managers. `days` also reads what each person did. */
export function useTeam(on: boolean, days = 0) {
  const [data, setData] = useState<(TeamData & { days: number }) | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await fetch(`/api/v2/team${days ? `?days=${days}&tz=${encodeURIComponent(tz)}` : ''}`, { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      setData({ ...((await res.json()) as TeamData), days });
      setFailed(false);
    } catch { setFailed(true); }
  }, [days]);
  useEffect(() => { if (on) queueMicrotask(() => void load()); }, [on, load]);
  /** Colleagues who can be called on: in the team now, without yourself. */
  const others = (data?.people ?? []).filter((p) => p.status === 'active' && p.userId && p.userId !== data?.me);
  return { data, others, failed, stale: data !== null && data.days !== days, reload: load };
}

/** "Whose calls": you, everyone, or one colleague. Empty when there is nobody else. */
export const whoseOptions = (others: TeamPerson[]) => (others.length ? [{ value: '', label: 'Your calls' }, { value: 'team', label: 'Everyone' }, ...others.map((p) => ({ value: p.userId!, label: p.name }))] : []);
