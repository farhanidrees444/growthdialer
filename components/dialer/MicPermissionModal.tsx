'use client';

import { useState } from 'react';
import { Mic, MicOff, X } from 'lucide-react';
import { useWebPhone } from '@/contexts/webphone-context';

export default function MicPermissionModal() {
  const { micPermission, requestMicPermission } = useWebPhone();
  const [requesting, setRequesting] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  // Only show when permission is unknown and not dismissed
  if (micPermission === 'granted' || dismissed) return null;

  const handleGrant = async () => {
    setRequesting(true);
    await requestMicPermission();
    setRequesting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="relative mx-4 w-full max-w-sm rounded-2xl border border-gd-line bg-[oklch(0.10_0.006_285)] p-6 shadow-2xl">
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="absolute right-4 top-4 flex h-7 w-7 items-center justify-center rounded-full text-gd-fg-muted hover:bg-gd-line-strong hover:text-white transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center gap-4 text-center">
          {micPermission === 'denied' ? (
            <>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-gd-danger/30 bg-gd-danger-soft">
                <MicOff className="h-7 w-7 text-gd-danger" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Microphone blocked</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-gd-fg-muted">
                  Your browser has blocked microphone access. To make calls, open your
                  browser settings, find the permissions for this site, and allow the
                  microphone.
                </p>
              </div>
              <div className="rounded-xl border border-gd-line bg-gd-hover px-4 py-3 text-left text-xs text-gd-fg-muted">
                <p className="font-semibold text-gd-fg-muted">Chrome / Edge:</p>
                <p>Click the lock icon in the address bar → Microphone → Allow</p>
              </div>
              <button
                type="button"
                onClick={() => setDismissed(true)}
                className="w-full rounded-xl border border-gd-line bg-gd-hover py-2.5 text-sm font-semibold text-gd-fg-muted hover:bg-gd-line-strong transition-colors"
              >
                Dismiss
              </button>
            </>
          ) : (
            <>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-gd-success/30 bg-gd-success-soft">
                <Mic className="h-7 w-7 text-gd-success" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Allow microphone access</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-gd-fg-muted">
                  To make calls directly from your browser you need to grant microphone
                  access. Your audio is never recorded without your explicit consent.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGrant}
                disabled={requesting}
                className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3 text-sm font-bold text-black shadow-lg shadow-emerald-500/25 transition hover:from-emerald-400 hover:to-emerald-500 disabled:opacity-60"
              >
                {requesting ? 'Requesting…' : 'Grant Permission'}
              </button>
              <button
                type="button"
                onClick={() => setDismissed(true)}
                className="text-xs text-gd-fg-subtle hover:text-gd-fg-muted transition-colors"
              >
                Skip for now
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
