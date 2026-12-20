"use client";

import { useCallback, useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import { LeadsProvider } from "@/contexts/leads-context";
import { ImportLeadsDialog } from "@/components/ImportLeadsDialog";
import { MobileNavProvider } from "@/contexts/mobile-nav-context";
import { TopHeader } from "@/components/layout/top-header";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { WebPhoneProvider } from "@/contexts/webphone-context";
import { CallProvider, useCallContext } from "@/lib/call-context";
import { CallOrchestratorProvider } from "@/contexts/call-orchestrator-context";
import ActiveCallOverlay from "@/components/active-call-overlay";
import CallsOverlay from "@/components/calls/calls-overlay";
import SaveAsLeadModal from "@/components/save-as-lead-modal";
import { WorkspaceProvider } from "@/contexts/workspace-context";
import { WorkspaceGate } from "@/components/workspace/workspace-gate";
import { CallsProvider } from "@/contexts/calls-context";
import { VoiceConnectionHud } from "@/components/voice/voice-connection-hud";
import { useSupabaseSession } from "@/lib/supabase/hooks";
import { PremiumOverlays } from "@/components/premium/premium-overlays";
import { FloatingEdgeProvider } from "@/components/layout/floating-edge-provider";
import { cn } from "@/lib/utils";
import { usePathname } from "next/navigation";
import "@/components/dashboard/dashboard-premium.css";
import { PageEnter } from "@/components/layout/page-enter";
import { PostHogIdentify } from "@/components/PostHogIdentify";
import { VoiceAccountBootstrap } from "@/components/voice/voice-account-bootstrap";
import { VoiceAudioUnlock } from "@/components/voice/voice-audio-unlock";
import { TrialBanner } from "@/components/layout/trial-banner";
import { SiteTheme } from "@/components/theme/site-theme";
import "@/app/(dashboard)/app-theme.css";

const SIDEBAR_KEY = "gd-sidebar-collapsed";

function DashboardOverlays({ userId }: { userId: string | undefined }) {
  const { showSaveAsLead, saveAsLeadPhone, dismissSaveAsLead } = useCallContext();
  return (
    <>
      <ActiveCallOverlay />
      <CallsOverlay />
      <VoiceConnectionHud />
      {showSaveAsLead && saveAsLeadPhone && (
        <SaveAsLeadModal phone={saveAsLeadPhone} onClose={dismissSaveAsLead} />
      )}
    </>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isOnboarding = pathname.startsWith("/workspace/setup");
  const session = useSupabaseSession();
  const userId = session?.user?.id;
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        setIsSidebarCollapsed(window.localStorage.getItem(SIDEBAR_KEY) === "1");
      } catch {
        /* storage unavailable */
      }
    });
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsSidebarCollapsed((collapsed) => {
      const next = !collapsed;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  // "[" toggles the sidebar (Linear-style), ignored while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      toggleSidebar();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleSidebar]);

  return (
    <SiteTheme className="app-root" syncDocument>
    <WorkspaceProvider>
      <PostHogIdentify />
      <VoiceAccountBootstrap />
      <VoiceAudioUnlock />
      <WebPhoneProvider>
        <CallProvider>
          <CallsProvider>
          <FloatingEdgeProvider>
          <CallOrchestratorProvider>
          <LeadsProvider>
            <MobileNavProvider>
            <ImportLeadsDialog />
            <div className="dashboard-shell relative flex h-[100dvh] flex-col overflow-hidden bg-gd-canvas text-gd-fg">
              {!isOnboarding && <TrialBanner />}
              <div className="relative flex min-h-0 flex-1 overflow-hidden">
                {!isOnboarding && (
                  <Sidebar
                    isDesktopCollapsed={isSidebarCollapsed}
                    onCollapseToggle={toggleSidebar}
                  />
                )}
                <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                  {!isOnboarding && (
                    <TopHeader
                      isSidebarCollapsed={isSidebarCollapsed}
                      onSidebarCollapseToggle={toggleSidebar}
                    />
                  )}
                  <div
                    className={cn(
                      "flex min-h-0 flex-1 flex-col overflow-hidden",
                      !isOnboarding && "pb-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom,0px))] lg:pb-0",
                    )}
                  >
                    <WorkspaceGate>
                      <PageEnter className="flex min-h-0 flex-1 flex-col overflow-hidden">
                        {children}
                      </PageEnter>
                    </WorkspaceGate>
                  </div>
                </div>
              </div>
            </div>
            {!isOnboarding && <MobileBottomNav />}
            <DashboardOverlays userId={userId} />
            <PremiumOverlays />
            </MobileNavProvider>
          </LeadsProvider>
          </CallOrchestratorProvider>
          </FloatingEdgeProvider>
          </CallsProvider>
        </CallProvider>
      </WebPhoneProvider>
    </WorkspaceProvider>
    </SiteTheme>
  );
}
