"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  Phone,
  LayoutDashboard,
  Users,
  BarChart2,
  Headphones,
  Zap,
  Trophy,
  ListOrdered,
  X,
  Hash,
  PhoneIncoming,
  ScrollText,
  LockKeyhole,
  Headset,
  CreditCard,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ChevronsUpDown,
} from "lucide-react";
import { useEffect, useState, Suspense } from "react";
import { useMobileNav } from "@/contexts/mobile-nav-context";
import { useSidebarCounts, formatSidebarCount } from "@/hooks/use-sidebar-counts";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCalls } from "@/contexts/calls-context";
import { BrandLogo, type BrandLogoVariant } from "@/components/ui/brand-logo";
import { useSiteTheme } from "@/components/theme/site-theme";
import { SidebarSkeleton } from "@/components/layout/sidebar-skeleton";
import { usePlan } from "@/lib/plan/use-plan";
import type { FeatureKey } from "@/lib/plan/plan-gates";
import { useSupabaseSession } from "@/lib/supabase/hooks";
import { useWorkspace } from "@/contexts/workspace-context";

type CountKey = "leads" | "recordings" | "numbers" | "calls";

type NavItem = {
  id: string;
  icon: LucideIcon;
  label: string;
  href: string;
  live?: boolean;
  countKey?: CountKey;
  managerOnly?: boolean;
  gateFeature?: FeatureKey;
};

type NavGroup = { title?: string; items: NavItem[] };

const NAV_GROUPS: NavGroup[] = [
  {
    items: [
      { id: "dashboard", icon: LayoutDashboard, label: "Dashboard", href: "/dashboard" },
      { id: "dialer", icon: Phone, label: "Dialer", href: "/dialer" },
      { id: "incoming", icon: PhoneIncoming, label: "Incoming", href: "/incoming", live: true },
    ],
  },
  {
    title: "Pipeline",
    items: [
      { id: "leads", icon: Users, label: "Leads", href: "/leads", countKey: "leads" },
      { id: "sequences", icon: ListOrdered, label: "Sequences", href: "/sequences" },
    ],
  },
  {
    title: "Insights",
    items: [
      { id: "call-logs", icon: ScrollText, label: "Call logs", href: "/call-logs", countKey: "calls" },
      { id: "recordings", icon: Headphones, label: "Recordings", href: "/recordings", countKey: "recordings" },
      { id: "analytics", icon: BarChart2, label: "Analytics", href: "/analytics" },
    ],
  },
  {
    title: "Team",
    items: [
      { id: "leaderboard", icon: Trophy, label: "Leaderboard", href: "/leaderboard", gateFeature: "leaderboard" },
      { id: "coaching", icon: Headset, label: "Coaching", href: "/coaching", gateFeature: "coaching_dashboard" },
    ],
  },
  {
    title: "Workspace",
    items: [
      { id: "numbers", icon: Hash, label: "Phone numbers", href: "/numbers", countKey: "numbers" },
      { id: "integrations", icon: Zap, label: "Integrations", href: "/dashboard/integrations" },
      { id: "billing", icon: CreditCard, label: "Billing", href: "/billing" },
      { id: "settings", icon: Settings, label: "Settings", href: "/settings" },
    ],
  },
];

const PREFETCH_HREFS = new Set(["/dialer", "/leads", "/analytics"]);

const PLAN_LABELS: Record<string, string> = {
  trial: "Trial",
  starter: "Starter",
  growth: "Growth",
  pro: "Pro",
};

function isNavActive(pathname: string, searchParams: URLSearchParams, item: NavItem): boolean {
  if (item.href.includes("?")) {
    const [path, query] = item.href.split("?");
    if (pathname !== path) return false;
    const expected = new URLSearchParams(query);
    for (const [key, val] of expected.entries()) {
      if (searchParams.get(key) !== val) return false;
    }
    return true;
  }

  if (item.href === "/settings") {
    if (pathname !== "/settings" && !pathname.startsWith("/settings/")) return false;
    return searchParams.get("tab") !== "calling";
  }

  if (item.href === "/dashboard") return pathname === "/dashboard";
  if (item.href === "/numbers") return pathname.startsWith("/numbers") || pathname.startsWith("/my-numbers");

  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function NavCount({ countKey, counts }: { countKey: CountKey; counts: ReturnType<typeof useSidebarCounts> }) {
  const raw = counts[countKey];
  const formatted = formatSidebarCount(raw);
  if (raw === null) {
    return <span className="h-3.5 w-5 shrink-0 animate-pulse rounded bg-gd-hover motion-reduce:animate-none" aria-hidden />;
  }
  if (!formatted || raw === 0) return null;
  return (
    <span className="shrink-0 text-[11px] font-medium tabular-nums text-gd-fg-subtle group-aria-[current=page]/nav:text-gd-fg-muted">
      {formatted}
    </span>
  );
}

function SidebarNavItem({
  item,
  active,
  collapsed,
  counts,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  counts: ReturnType<typeof useSidebarCounts>;
  onNavigate: () => void;
}) {
  const Icon = item.icon;
  const { isRinging } = useCalls();
  const { can } = usePlan();
  const ringing = item.live && isRinging;
  const locked = item.gateFeature ? !can(item.gateFeature) : false;

  const link = (
    <Link
      href={locked ? "/pricing?highlight=growth" : item.href}
      prefetch={PREFETCH_HREFS.has(item.href)}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        "group/nav relative flex h-8 items-center rounded-gd-md text-[13px] font-medium outline-none",
        "transition-colors duration-150 focus-visible:shadow-[var(--gd-ring)]",
        collapsed ? "w-9 justify-center" : "gap-2.5 px-2.5",
        active
          ? "bg-gd-raised text-gd-fg shadow-gd-1"
          : "text-gd-fg-muted hover:bg-gd-hover hover:text-gd-fg",
        locked && !active && "text-gd-fg-subtle",
      )}
    >
      {active && !collapsed && (
        <span className="absolute -left-2 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-gd-accent" aria-hidden />
      )}
      <span className="relative flex shrink-0 items-center justify-center">
        <Icon
          className={cn("h-4 w-4", active ? "text-gd-accent-text" : "text-gd-fg-subtle group-hover/nav:text-gd-fg-muted")}
          strokeWidth={active ? 2.1 : 1.8}
          aria-hidden
        />
        {ringing && (
          <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-gd-success ring-2 ring-[var(--gd-sunken)]" aria-hidden />
        )}
      </span>

      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {locked && <LockKeyhole className="h-3 w-3 shrink-0 text-gd-fg-subtle" aria-label="Upgrade required" />}
          {ringing && (
            <span className="shrink-0 rounded-full bg-gd-success-soft px-1.5 py-px text-[10px] font-semibold text-gd-success">
              Ringing
            </span>
          )}
          {item.countKey && <NavCount countKey={item.countKey} counts={counts} />}
        </>
      )}
    </Link>
  );

  if (!collapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger render={link} />
      <TooltipContent side="right" sideOffset={10} className="flex items-center gap-2">
        {item.label}
        {locked && <LockKeyhole className="h-3 w-3 opacity-60" aria-hidden />}
        {ringing && <span className="text-[10px] font-semibold text-gd-success">Ringing</span>}
      </TooltipContent>
    </Tooltip>
  );
}

function WorkspaceBlock({ collapsed, onNavigate }: { collapsed: boolean; onNavigate: () => void }) {
  const session = useSupabaseSession();
  const { currentWorkspace } = useWorkspace();
  const { plan } = usePlan();
  const fullName: string | undefined = session?.user?.user_metadata?.full_name;
  const firstName = fullName?.trim().split(/\s+/)[0];
  const name = currentWorkspace?.name ?? (firstName ? `${firstName}'s workspace` : "My workspace");
  const initial = (currentWorkspace?.name ?? firstName ?? "G").charAt(0).toUpperCase();

  return (
    <Link
      href="/settings"
      onClick={onNavigate}
      aria-label={`${name} — workspace settings`}
      className={cn(
        "group flex items-center rounded-gd-md outline-none transition-colors hover:bg-gd-hover focus-visible:shadow-[var(--gd-ring)]",
        collapsed ? "h-9 w-9 justify-center" : "h-10 gap-2.5 px-2",
      )}
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-gd-sm bg-gd-accent text-[11px] font-semibold text-gd-accent-fg">
        {initial}
      </span>
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-gd-fg">{name}</span>
            <span className="block truncate text-[11px] text-gd-fg-subtle">{PLAN_LABELS[plan] ?? "Trial"} plan</span>
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-gd-fg-subtle group-hover:text-gd-fg-muted" aria-hidden />
        </>
      )}
    </Link>
  );
}

function PlanFooter({ collapsed }: { collapsed: boolean }) {
  const { isTrialing, trialEndsAt } = usePlan();
  const [now] = useState(() => Date.now());
  if (!isTrialing || !trialEndsAt || collapsed) return null;
  const ms = new Date(trialEndsAt).getTime() - now;
  if (!Number.isFinite(ms)) return null;
  const daysLeft = Math.max(0, Math.ceil(ms / 86_400_000));
  const pct = Math.min(100, Math.max(4, ((7 - Math.min(daysLeft, 7)) / 7) * 100));

  return (
    <div className="mx-2 mb-2 rounded-gd-lg border border-gd-line bg-gd-panel p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[12px] font-semibold text-gd-fg">Free trial</p>
        <p className="text-[11px] tabular-nums text-gd-fg-subtle">
          {daysLeft} day{daysLeft === 1 ? "" : "s"} left
        </p>
      </div>
      <div
        className="mt-2 h-1 overflow-hidden rounded-full bg-gd-hover"
        role="progressbar"
        aria-label="Trial used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
      >
        <div className="h-full rounded-full bg-gd-accent" style={{ width: `${pct}%` }} />
      </div>
      <Link
        href="/pricing"
        className="mt-2.5 inline-flex text-[12px] font-medium text-gd-accent-text outline-none hover:underline focus-visible:underline"
      >
        Choose a plan
      </Link>
    </div>
  );
}

export default function Sidebar({
  isDesktopCollapsed = false,
  onCollapseToggle,
}: {
  isDesktopCollapsed?: boolean;
  onCollapseToggle?: () => void;
}) {
  return (
    <Suspense fallback={<SidebarSkeleton collapsed={isDesktopCollapsed} />}>
      <SidebarInner isDesktopCollapsed={isDesktopCollapsed} onCollapseToggle={onCollapseToggle} />
    </Suspense>
  );
}

function SidebarInner({
  isDesktopCollapsed,
  onCollapseToggle,
}: {
  isDesktopCollapsed: boolean;
  onCollapseToggle?: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isOpen, close } = useMobileNav();
  const { isDark } = useSiteTheme();
  const logoVariant: BrandLogoVariant = isDark ? "icon-dark" : "icon-light";
  const counts = useSidebarCounts();
  const [isDesktopViewport, setIsDesktopViewport] = useState(false);
  const collapsed = isDesktopCollapsed && isDesktopViewport;

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktopViewport(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={close}
          aria-hidden
        />
      )}

      <aside
        aria-label="Primary"
        className={cn(
          "flex flex-col border-r border-gd-line bg-gd-sunken text-gd-fg",
          "fixed inset-y-0 left-0 z-50 transition-[width,transform] duration-200 ease-[var(--gd-ease)] motion-reduce:transition-none",
          isOpen ? "translate-x-0" : "-translate-x-full",
          "lg:static lg:z-auto lg:h-full lg:shrink-0 lg:translate-x-0",
          collapsed ? "w-[60px]" : "w-[264px] lg:w-[232px]",
        )}
      >
        {/* Brand row */}
        <div className={cn("flex h-14 shrink-0 items-center", collapsed ? "justify-center px-2" : "justify-between pl-4 pr-2")}>
          <BrandLogo
            href="/dashboard"
            onClick={close}
            showText={!collapsed}
            size="xs"
            variant={logoVariant}
            wordmarkTone={isDark ? "onDark" : "onLight"}
            priority
            className="min-w-0"
          />
          {!collapsed && onCollapseToggle && (
            <button
              type="button"
              onClick={onCollapseToggle}
              aria-label="Collapse sidebar"
              title="Collapse sidebar  ["
              className="hidden h-8 w-8 items-center justify-center rounded-gd-md text-gd-fg-subtle outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)] lg:flex"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={close}
            className="flex h-10 w-10 items-center justify-center rounded-gd-md text-gd-fg-subtle outline-none hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)] lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className={cn("shrink-0 pb-2", collapsed ? "flex justify-center px-2" : "px-2")}>
          <WorkspaceBlock collapsed={collapsed} onNavigate={close} />
        </div>

        <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-2 pb-3 scrollbar-thin">
          {NAV_GROUPS.map((group, gi) => (
            <div key={group.title ?? gi} className={cn(gi > 0 && "mt-4")}>
              {group.title && !collapsed && (
                <p className="mb-1 px-2.5 text-[11px] font-medium text-gd-fg-subtle">{group.title}</p>
              )}
              {group.title && collapsed && <div className="mx-auto mb-2 h-px w-5 bg-gd-line" aria-hidden />}
              <ul className={cn("space-y-px", collapsed && "flex flex-col items-center")}>
                {group.items.map((item) => (
                  <li key={item.id}>
                    <SidebarNavItem
                      item={item}
                      active={isNavActive(pathname, searchParams, item)}
                      collapsed={collapsed}
                      counts={counts}
                      onNavigate={close}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <PlanFooter collapsed={collapsed} />

        {collapsed && onCollapseToggle && (
          <div className="hidden shrink-0 justify-center border-t border-gd-line py-2 lg:flex">
            <button
              type="button"
              onClick={onCollapseToggle}
              aria-label="Expand sidebar"
              className="flex h-9 w-9 items-center justify-center rounded-gd-md text-gd-fg-subtle outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
