import type { Permission } from "@futeone/contracts";
import {
  CheckSquare,
  FileDiff,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  RotateCcw,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  primaryMobile?: boolean;
  permission?: Permission;
}

export const WORKSPACE_NAV_ITEMS: readonly NavItem[] = [
  { label: "Home", href: "/overview", icon: LayoutDashboard, primaryMobile: true },
  { label: "Projects", href: "/projects", icon: FolderKanban, primaryMobile: true },
  { label: "Versions", href: "/versions", icon: GitBranch },
  { label: "Revisions", href: "/revisions", icon: RotateCcw, permission: "change:read_pending" },
  { label: "Changes", href: "/changes", icon: FileDiff, primaryMobile: true },
  { label: "Approvals", href: "/approvals", icon: CheckSquare, primaryMobile: true },
  { label: "Settings", href: "/settings", icon: Settings },
] as const;

export const MOBILE_PRIMARY_NAV_ITEMS = WORKSPACE_NAV_ITEMS.filter((item) => item.primaryMobile);
export const MOBILE_SECONDARY_NAV_ITEMS = WORKSPACE_NAV_ITEMS.filter((item) => !item.primaryMobile);
