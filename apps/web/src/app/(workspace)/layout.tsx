"use client";

import type { UnreadCount } from "@futeone/contracts";
import { LogOut } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { NotificationBell } from "@/components/navigation/notification-bell";
import { RoleBadge } from "@/components/navigation/role-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { apiRequest } from "@/lib/api-client";

export const ALERTS_UPDATED_EVENT = "futeone:alerts-updated";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { session, loading, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadUnreadCount = useCallback(async () => {
    if (!session) {
      setUnreadCount(0);
      return;
    }
    try {
      const data = await apiRequest<UnreadCount>("/notifications/unread-count");
      setUnreadCount(data.count);
    } catch {
      setUnreadCount(0);
    }
  }, [session]);

  useEffect(() => {
    if (!loading && !session) {
      router.replace("/login");
    }
  }, [loading, session, router]);

  useEffect(() => {
    void loadUnreadCount();
  }, [loadUnreadCount, pathname]);

  useEffect(() => {
    const handler = () => void loadUnreadCount();
    window.addEventListener(ALERTS_UPDATED_EVENT, handler);
    return () => window.removeEventListener(ALERTS_UPDATED_EVENT, handler);
  }, [loadUnreadCount]);

  useEffect(() => {
    if (!session) {
      return;
    }

    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        void loadUnreadCount();
      }
    };

    const intervalId = window.setInterval(refreshIfVisible, 30_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [session, loadUnreadCount]);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logout();
      toast.success("Signed out.");
      router.replace("/login");
    } catch {
      toast.error("Could not sign out cleanly. Please refresh.");
    } finally {
      setSigningOut(false);
    }
  }

  if (loading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="flex w-full max-w-xs flex-col gap-3">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    );
  }

  return (
    <AppShell
      orgName={session.organisation.name}
      contextLabel="Change Management"
      unreadCount={unreadCount}
      topbarRightSlot={
        <>
          <NotificationBell
            unreadCount={unreadCount}
            onUpdated={() => {
              void loadUnreadCount();
            }}
          />
          <RoleBadge role={session.user.role} className="hidden sm:inline-flex" />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleLogout()}
            disabled={signingOut}
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{signingOut ? "Signing out..." : "Sign out"}</span>
          </Button>
        </>
      }
      sidebarFooterSlot={
        <div className="flex flex-col gap-0.5 pb-10">
          <p className="truncate text-xs font-medium text-text-primary">
            {session.user.displayName}
          </p>
          <p className="truncate text-xs text-text-secondary">{session.user.email}</p>
        </div>
      }
    >
      {children}
    </AppShell>
  );
}
