"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";

const ROLE_LABELS: Record<string, string> = {
  DESIGNER: "Designer",
  REVIEWER: "Reviewer",
  MARKETING: "Marketing",
  SALES: "Sales",
};

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { session, loading, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!loading && !session) {
      router.replace("/login");
    }
  }, [loading, session, router]);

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

  const roleLabel = ROLE_LABELS[session.user.role] ?? session.user.role;

  return (
    <AppShell
      orgName={session.organisation.name}
      contextLabel="Project Change Desk"
      topbarRightSlot={
        <>
          <Badge variant="neutral" className="hidden sm:inline-flex">
            {roleLabel}
          </Badge>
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
        <div className="flex flex-col gap-1">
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
