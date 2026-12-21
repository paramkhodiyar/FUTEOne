import {
  Bell,
  CheckSquare,
  FileDiff,
  FolderKanban,
  LayoutDashboard,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  primaryMobile?: boolean;
}

export const WORKSPACE_NAV_ITEMS: readonly NavItem[] = [
  { label: "Home", href: "/overview", icon: LayoutDashboard, primaryMobile: true },
  { label: "Projects", href: "/projects", icon: FolderKanban, primaryMobile: true },
  { label: "Changes", href: "/changes", icon: FileDiff, primaryMobile: true },
  { label: "Alerts", href: "/notifications", icon: Bell, primaryMobile: true },
  { label: "Approvals", href: "/approvals", icon: CheckSquare },
  { label: "Settings", href: "/settings", icon: Settings },
] as const;

export const MOBILE_PRIMARY_NAV_ITEMS = WORKSPACE_NAV_ITEMS.filter((item) => item.primaryMobile);
export const MOBILE_SECONDARY_NAV_ITEMS = WORKSPACE_NAV_ITEMS.filter((item) => !item.primaryMobile);
