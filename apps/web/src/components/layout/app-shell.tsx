import type { ReactNode } from "react";
import { MobileBottomNav } from "@/components/navigation/mobile-bottom-nav";
import { Sidebar } from "@/components/navigation/sidebar";
import { Topbar } from "@/components/navigation/topbar";

export interface AppShellProps {
  children: ReactNode;
  orgName?: string;
  contextLabel?: string;
  topbarRightSlot?: ReactNode;
  sidebarFooterSlot?: ReactNode;
  unreadCount?: number;
}

/**
 * Responsive application shell.
 * Desktop/tablet uses a persistent CSS Grid sidebar + main column.
 * Mobile hides the sidebar and renders a fixed bottom nav with safe-area padding.
 */
export function AppShell({
  children,
  orgName,
  contextLabel,
  topbarRightSlot,
  sidebarFooterSlot,
  unreadCount = 0,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-canvas md:grid md:grid-cols-[240px_minmax(0,1fr)]">
      <Sidebar orgName={orgName} footerSlot={sidebarFooterSlot} unreadCount={unreadCount} />

      <div className="flex min-w-0 flex-col">
        <Topbar orgName={orgName} contextLabel={contextLabel} rightSlot={topbarRightSlot} />
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-8 md:pb-10">
          {children}
        </main>
      </div>

      <MobileBottomNav unreadCount={unreadCount} />
    </div>
  );
}
