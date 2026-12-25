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
      className="fixed inset-x-3 bottom-3 z-[70] mx-auto rounded-xl bg-[#15101f] p-4 text-white shadow-[0_24px_60px_-20px_rgba(21,16,31,.7)] sm:flex sm:w-fit sm:items-center sm:gap-5 sm:py-2.5 sm:pl-5 sm:pr-2.5"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <p id="gd-consent-title" className="sr-only">
        Is it OK to count your visit?
      </p>
      <p id="gd-consent-text" className="text-[13px] leading-relaxed text-[#c3bad6]">
        Is it OK to count which pages you use? The cookies that keep you signed in stay either way.{" "}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-white">
          Privacy policy
        </Link>
      </p>
      <div className="mt-3 flex shrink-0 gap-2 sm:mt-0">
        <button
          type="button"
          onClick={() => choose("denied")}
          className="flex-1 rounded-lg border sm:py-2 border-[#4a4260] px-3 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-white/10"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => choose("granted")}
          className="flex-1 rounded-lg bg-[#5a49e6] sm:py-2 px-3 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#6a5af0]"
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
