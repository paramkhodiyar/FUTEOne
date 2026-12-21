import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell
      orgName="Phase 0 Foundation"
      contextLabel="Project Change Desk"
      topbarRightSlot={<Badge variant="neutral">Setup</Badge>}
      sidebarFooterSlot={
        <p className="text-xs leading-relaxed text-text-secondary">
          Every change, clearly traced.
        </p>
      }
    >
      {children}
    </AppShell>
  );
}
