"use client";

import {
  BarChart3,
  Bike,
  ClipboardCheck,
  Clock,
  House,
  LogOut,
  PlusCircle,
  Settings,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useOrg } from "@/components/auth/org-provider";
import { Logo } from "@/components/ui/misc";
import { signOut } from "@/lib/auth/client-session";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { usePendingApprovals } from "@/lib/data/use-money";
import { cn } from "@/lib/cn";
import { NAV_ITEMS, type NavIconName } from "./nav-items";

const ICONS: Record<NavIconName, typeof House> = {
  home: House,
  yard: Bike,
  checkin: PlusCircle,
  customers: Users,
  shift: Clock,
  approvals: ClipboardCheck,
  expenses: Wallet,
  reports: BarChart3,
  staff: UserCog,
  settings: Settings,
};

/**
 * Responsive app frame:
 * - Phones (< 768px): top bar + fixed bottom tab bar with a raised "Bring in" button.
 * - Tablets (768–1023px): compact icon rail on the left (labels as tooltips).
 * - Laptops/desktops (≥ 1024px): full sidebar with labels and user card.
 * Content is capped at a readable width on very wide screens.
 */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() ||
    "?"
  );
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-strong ring-1 ring-brand/15",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { org, member, can } = useOrg();
  const orgId = org.id;
  const orgName = org.name;
  const userName = member.displayName || "Staff";
  const role = member.role;
  const pendingApprovals = usePendingApprovals(org.id, can("approvals.decide"))?.length ?? 0;
  const badgeFor = (icon: NavIconName) => (icon === "approvals" ? pendingApprovals : 0);
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const today = new Date().toLocaleDateString("en-UG", {
    timeZone: org.settings.timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const items = NAV_ITEMS.filter((item) => can(item.permission)).map((item) => ({
    ...item,
    href: `/o/${orgId}/${item.segment}`,
  }));
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-dvh w-full flex-1">
      {/* Side navigation — icon rail on tablets, full sidebar on laptops+ */}
      <aside className="sticky top-0 hidden h-dvh w-20 shrink-0 flex-col border-r border-border bg-surface md:flex lg:w-64">
        <div className="flex h-16 items-center justify-center border-b border-border px-3 lg:justify-start lg:px-5">
          <Logo className="text-lg [&>span:last-child]:hidden lg:[&>span:last-child]:inline" />
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-4">
          {items.map(({ href, label, icon }) => {
            const Icon = ICONS[icon];
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                title={label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-11 items-center justify-center gap-3 rounded-xl px-3 text-sm transition-colors lg:justify-start",
                  active
                    ? "bg-brand-soft font-semibold text-brand-strong"
                    : "font-medium text-muted hover:bg-surface-muted hover:text-foreground",
                )}
              >
                <Icon
                  className={cn("size-5 shrink-0", active ? "text-brand" : "text-muted/80")}
                  strokeWidth={active ? 2.25 : 1.75}
                  aria-hidden="true"
                />
                <span className="sr-only lg:not-sr-only">{label}</span>
                {badgeFor(icon) > 0 && (
                  <span
                    className="min-w-5 rounded-full bg-accent px-1.5 text-center text-xs leading-5 font-semibold text-foreground max-lg:absolute max-lg:top-0.5 max-lg:right-1 lg:ml-auto"
                    aria-label={`${badgeFor(icon)} waiting`}
                  >
                    {badgeFor(icon)}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-border p-3 lg:p-4">
          <div className="hidden items-center gap-3 px-1 lg:flex">
            <Avatar name={userName} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{userName}</p>
              <p className="text-xs text-muted">{ROLE_LABELS[role]}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            title="Sign out / switch user"
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:opacity-50 lg:mt-2 lg:justify-start"
          >
            <LogOut className="size-4 shrink-0" aria-hidden="true" />
            <span className="sr-only lg:not-sr-only">
              {signingOut ? "Signing out…" : "Sign out"}
            </span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col bg-canvas">
        {/* Top bar */}
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={userName} className="md:hidden" />
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold tracking-tight">{orgName}</p>
              <p className="truncate text-xs text-muted lg:hidden">
                {userName} · {ROLE_LABELS[role]}
              </p>
            </div>
          </div>
          <p className="hidden shrink-0 text-sm text-muted lg:block">{today}</p>
          <div className="flex shrink-0 items-center gap-1 md:hidden">
            {items
              .filter((item) => item.icon === "approvals" || item.icon === "settings")
              .map(({ href, label, icon }) => {
                const Icon = ICONS[icon];
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-label={label}
                    className={cn(
                      "relative flex size-11 items-center justify-center rounded-xl hover:bg-surface-muted",
                      isActive(href) ? "text-brand" : "text-muted",
                    )}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                    {badgeFor(icon) > 0 && (
                      <span className="absolute top-1 right-1 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] leading-4 font-bold text-black">
                        {badgeFor(icon)}
                      </span>
                    )}
                  </Link>
                );
              })}
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-label="Sign out or switch user"
              className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-surface-muted disabled:opacity-50"
            >
              <LogOut className="size-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        <main className="w-full flex-1 px-3 py-5 pb-28 min-[380px]:px-4 sm:px-6 sm:py-6 md:pb-8 lg:px-8 2xl:px-12">
          <div className="mx-auto w-full max-w-screen-2xl">{children}</div>
        </main>
      </div>

      {/* Bottom tab bar — phones */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="mx-auto flex max-w-lg items-stretch justify-around">
          {items
            .filter((item) => ["home", "yard", "checkin", "customers"].includes(item.icon))
            .map(({ href, label, icon, primary }) => {
              const Icon = ICONS[icon];
              const active = isActive(href);
              return (
                <li key={href} className="min-w-0 flex-1">
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] min-[380px]:text-xs",
                      active ? "font-semibold text-brand" : "font-medium text-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "flex items-center justify-center",
                        primary &&
                          "-mt-5 size-12 rounded-full bg-brand text-brand-foreground shadow-raised ring-4 ring-surface",
                      )}
                    >
                      <Icon className={primary ? "size-6" : "size-5"} aria-hidden="true" />
                    </span>
                    <span className="max-w-full truncate">{label}</span>
                  </Link>
                </li>
              );
            })}
        </ul>
      </nav>
    </div>
  );
}
