import 'server-only';

const QUERY_TIMEOUT_MS = 8_000;

/** Resolve to null on error or timeout; never throws. */
export async function soft<T>(work: PromiseLike<T> | (() => PromiseLike<T>), ms = QUERY_TIMEOUT_MS): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const p = typeof work === 'function' ? work() : work;
    return await Promise.race([
      Promise.resolve(p),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } catch (err) {
    console.error('[CONSOLE] source failed:', err instanceof Error ? err.message : 'unknown');
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const memoStore = new Map<string, { at: number; value: Promise<unknown> }>();

/**
 * Keep an expensive read warm for `ttlMs` inside one server instance, so
 * moving between sections does not re-run the cross-tenant scans each time.
 * Failed reads (null, or anything `keep` rejects) are not kept.
 */
export function memo<T>(key: string, ttlMs: number, fn: () => Promise<T>, keep: (v: T) => boolean = () => true): Promise<T> {
  const hit = memoStore.get(key);
  const now = Date.now();
  if (hit && now - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = fn().then((v) => {
    if (v == null || !keep(v)) memoStore.delete(key);
    return v;
  });
  value.catch(() => memoStore.delete(key));
  memoStore.set(key, { at: now, value });
  return value;
}

/** Drop warm reads after a write, so the next render shows it. */
export function forget(prefix: string): void {
  for (const k of memoStore.keys()) if (k.startsWith(prefix)) memoStore.delete(k);
}
