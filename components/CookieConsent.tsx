"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  CONSENT_CHANGE_EVENT,
  CONSENT_OPEN_EVENT,
  browserPrivacySignal,
  saveConsent,
  shouldShowBanner,
  storedOrPageConsent,
  type ConsentChoice,
} from "@/lib/analytics/consent";

/**
 * Cookie banner. Analytics and session replay stay off until "Accept".
 * Visitors with Do-Not-Track / Global Privacy Control are never asked (treated
 * as "Decline"). The footer "Cookie settings" link reopens it.
 */
function subscribe(onChange: () => void) {
  window.addEventListener(CONSENT_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const undecided = () => shouldShowBanner(storedOrPageConsent(), browserPrivacySignal());

export function CookieConsent() {
  // Server render and first paint: hidden, so the banner never causes a hydration mismatch.
  const needsAnswer = useSyncExternalStore(subscribe, undecided, () => false);
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    const reopen = () => setReopened(true);
    window.addEventListener(CONSENT_OPEN_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, reopen);
  }, []);

  if (!needsAnswer && !reopened) return null;

  const choose = (choice: ConsentChoice) => {
    setReopened(false);
    saveConsent(choice);
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="gd-consent-title"
      aria-describedby="gd-consent-text"
      className="fixed inset-x-3 bottom-3 z-[70] mx-auto max-w-md rounded-2xl border border-white/10 bg-zinc-950/95 p-4 text-white shadow-2xl backdrop-blur sm:inset-x-auto sm:left-4 sm:bottom-4 sm:mx-0"
      style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
    >
      <p id="gd-consent-title" className="text-[14px] font-semibold">
        Cookies on GrowthDialer
      </p>
      <p id="gd-consent-text" className="mt-1.5 text-[13px] leading-relaxed text-zinc-300">
        We use essential cookies to keep you signed in. With your OK we also use analytics cookies to see which
        pages and features help, so we can improve the product.{" "}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-white">
          Privacy policy
        </Link>
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => choose("denied")}
          className="flex-1 rounded-lg border border-white/15 px-3 py-2 text-[13px] font-medium text-zinc-200 transition-colors hover:bg-white/10"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => choose("granted")}
          className="flex-1 rounded-lg bg-white px-3 py-2 text-[13px] font-semibold text-zinc-950 transition-colors hover:bg-zinc-200"
        >
          Accept
        </button>
      </div>
    </div>
  );
}

/** Footer link that reopens the banner. */
export function CookieSettingsLink({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}
      className={className}
    >
      Cookie settings
    </button>
  );
}
