"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { cn } from "@/lib/utils";
import { WORKSPACE_NAV_ITEMS } from "./nav-config";

export interface SidebarProps {
  orgName?: string;
  footerSlot?: ReactNode;
  unreadCount?: number;
}

export function Sidebar({ orgName = "Workspace", footerSlot, unreadCount = 0 }: SidebarProps) {
  const pathname = usePathname();
  const { can } = useAuth();
  const visibleItems = WORKSPACE_NAV_ITEMS.filter(
    (item) => !item.permission || can(item.permission),
  );

  return (
    <aside
      aria-label="Primary sidebar"
      className="hidden md:sticky md:top-0 md:flex md:h-screen md:flex-col md:self-start md:border-r md:border-border md:bg-surface"
    >
      <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-border px-5">
        <span
          aria-hidden="true"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sage-strong text-xs font-semibold tracking-tight text-white"
        >
          F
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight text-text-primary">FuteOne</p>
          <p className="truncate text-xs text-text-secondary">{orgName}</p>
        </div>
      </div>

      <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
        {visibleItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          const showUnread = item.href === "/notifications" && unreadCount > 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative flex items-center justify-between gap-3 rounded-md px-3 py-2 text-sm font-medium transition-all duration-150",
                isActive
                  ? "bg-sage-soft text-sage-strong"
                  : "text-text-secondary hover:bg-surface-subtle hover:text-text-primary",
              )}
            >
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r-full bg-sage-strong"
                />
              ) : null}
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </span>
              {showUnread ? (
                <span className="rounded-sm bg-clay-soft px-1.5 py-0.5 text-xs font-semibold text-clay-strong">
                  {unreadCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {footerSlot ? <div className="shrink-0 border-t border-border p-3">{footerSlot}</div> : null}
    </aside>
  );
}
