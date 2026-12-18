'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { ownCallsOrFilter } from '@/lib/auth/call-access';
import { useMicCheckPassed } from '@/hooks/use-onboarding-client-state';
import { SAMPLE_LEAD_SOURCE } from '@/lib/onboarding/sample-leads';

export type ActivationStepId =
  | 'phone_number'
  | 'import_leads'
  | 'mic_check'
  | 'first_call'
  | 'first_disposition';

/** Display / completion order of the activation path. */
export const ACTIVATION_STEP_ORDER: ActivationStepId[] = [
  'phone_number',
  'import_leads',
  'mic_check',
  'first_call',
  'first_disposition',
];

export interface ActivationProgress {
  loading: boolean;
  steps: Record<ActivationStepId, boolean>;
  completedCount: number;
  totalSteps: number;
  leadCount: number;
  /** Onboarding practice leads (fictional numbers) — subset of leadCount. */
  sampleLeadCount: number;
  numberCount: number;
  callCount: number;
  /** Calls that actually connected (duration > 0). Gates the KPI row. */
  completedCallCount: number;
  refresh: () => void;
}

export { isActivationDismissed, dismissActivationChecklist } from '@/lib/onboarding/activation-storage';

interface ProgressCounts {
  leads: number;
  sampleLeads: number;
  numbers: number;
  calls: number;
  completedCalls: number;
  dispositions: number;
}

async function fetchProgressCounts(): Promise<ProgressCounts | null> {
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const ownFilter = ownCallsOrFilter(null, user.id);
    const [leadsRes, sampleRes, numbersRes, callsRes, completedRes, dispRes] = await Promise.all([
      supabase
        .from('leads')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .is('deleted_at', null),
      supabase
        .from('leads')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('source', SAMPLE_LEAD_SOURCE)
        .is('deleted_at', null),
      supabase
        .from('purchased_numbers')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('status', 'active'),
      supabase
        .from('calls')
        .select('id', { count: 'exact', head: true })
        .or(ownFilter),
      supabase
        .from('calls')
        .select('id', { count: 'exact', head: true })
        .or(ownFilter)
        .gt('duration_seconds', 0),
      supabase
        .from('calls')
        .select('id', { count: 'exact', head: true })
        .or(ownFilter)
        .not('disposition', 'is', null),
    ]);

    const results = [leadsRes, sampleRes, numbersRes, callsRes, completedRes, dispRes];
    if (results.some((r) => r.error)) {
      console.warn('[activation] progress read failed', results.find((r) => r.error)?.error?.message);
      return null;
    }

    return {
      leads: leadsRes.count ?? 0,
      sampleLeads: sampleRes.count ?? 0,
      numbers: numbersRes.count ?? 0,
      calls: callsRes.count ?? 0,
      completedCalls: completedRes.count ?? 0,
      dispositions: dispRes.count ?? 0,
    };
  } catch {
    return null;
  }
}

/**
 * Activation progress derived from real data (numbers, leads, calls) plus a
 * per-browser mic-check flag in localStorage. No dedicated DB table.
 */
export function useActivationProgress(): ActivationProgress {
  const [loading, setLoading] = useState(true);
  const [leadCount, setLeadCount] = useState(0);
  const [sampleLeadCount, setSampleLeadCount] = useState(0);
  const [numberCount, setNumberCount] = useState(0);
  const [callCount, setCallCount] = useState(0);
  const [completedCallCount, setCompletedCallCount] = useState(0);
  const [dispositionCount, setDispositionCount] = useState(0);
  const micPassed = useMicCheckPassed();

  // A failed read leaves `loading` true: the checklist stays hidden and the KPI
  // row stays visible, rather than showing "0 of N" to an established user.
  const apply = useCallback((counts: ProgressCounts | null) => {
    if (!counts) return;
    setLeadCount(counts.leads);
    setSampleLeadCount(counts.sampleLeads);
    setNumberCount(counts.numbers);
    setCallCount(counts.calls);
    setCompletedCallCount(counts.completedCalls);
    setDispositionCount(counts.dispositions);
    setLoading(false);
  }, []);

  const refresh = useCallback(() => {
    void fetchProgressCounts().then(apply);
  }, [apply]);

  useEffect(() => {
    let cancelled = false;
    void fetchProgressCounts().then((counts) => {
      if (!cancelled) apply(counts);
    });
    return () => { cancelled = true; };
  }, [apply]);

  const steps: Record<ActivationStepId, boolean> = {
    phone_number: numberCount > 0,
    import_leads: leadCount > 0,
    // A placed call proves the mic path works even if the check was skipped.
    mic_check: micPassed || callCount > 0,
    first_call: callCount > 0,
    first_disposition: dispositionCount > 0,
  };

  const completedCount = Object.values(steps).filter(Boolean).length;

  return {
    loading,
    steps,
    completedCount,
    totalSteps: ACTIVATION_STEP_ORDER.length,
    leadCount,
    sampleLeadCount,
    numberCount,
    callCount,
    completedCallCount,
    refresh,
  };
}
