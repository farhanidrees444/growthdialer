'use client';

import { useCallback, useEffect, useState } from 'react';

/** A choice that is kept on this device (a sort order, a filter), so the page opens the way you left it. */
export function useSaved<T extends string>(key: string, initial: T, allowed: readonly T[]): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem(key) as T | null;
        if (saved && allowed.includes(saved)) setValue(saved);
      } catch { /* starts with the usual choice */ }
    });
    // The list of allowed values is fixed for a key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const save = useCallback((next: T) => {
    setValue(next);
    try { localStorage.setItem(key, next); } catch { /* kept for this visit */ }
  }, [key]);
  return [value, save];
}

/** The same for a list or an object. `check` throws away anything that does not have the right shape. */
export function useSavedValue<T>(key: string, initial: T, check: (value: unknown) => value is T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (check(saved)) setValue(saved);
      } catch { /* starts with the usual choice */ }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const save = useCallback((next: T) => {
    setValue(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* kept for this visit */ }
  }, [key]);
  return [value, save];
}
