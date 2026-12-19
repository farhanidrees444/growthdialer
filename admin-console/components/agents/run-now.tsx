'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Play } from 'lucide-react';
import { toast } from '@/components/kit';
import { btn } from '@/components/ui';
import { cn } from '@/lib/cn';

type RunResponse =
  | { ok: true; results: { agent: string; status: string; findings: number; inserted: number; closed: number; error?: string }[]; llmPolished: number }
  | { ok: false; message?: string; error?: string };

/** POST /api/agents/run (founder session). Agents only read data and write suggestions. */
export function RunNowButton({ agent, label = 'Run now', primary = false }: { agent?: string; label?: string; primary?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      disabled={busy}
      className={cn(btn.base, primary ? btn.primary : btn.secondary, btn.sm)}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await fetch('/api/agents/run', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(agent ? { agent } : {}),
          });
          const j = (await r.json().catch(() => ({}))) as RunResponse;
          if (!j.ok) {
            toast.error(j.message ?? j.error ?? 'Run failed.');
          } else {
            const failed = j.results.filter((x) => x.status !== 'ok');
            const found = j.results.reduce((n, x) => n + x.findings, 0);
            const added = j.results.reduce((n, x) => n + x.inserted, 0);
            if (failed.length) toast.error(`${failed.map((x) => x.agent).join(', ')} failed: ${failed[0].error ?? 'see log'}`);
            else toast(`Done: ${found} open item${found === 1 ? '' : 's'}, ${added} new`);
          }
        } catch {
          toast.error('Run failed. Try again.');
        } finally {
          setBusy(false);
          start(() => router.refresh());
        }
      }}
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Play className="h-3.5 w-3.5" aria-hidden />}
      {busy ? 'Running…' : label}
    </button>
  );
}
