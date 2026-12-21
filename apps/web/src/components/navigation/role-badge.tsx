import type { UserRole } from "@futeone/contracts";
import { Megaphone, PenTool, ShieldCheck, TrendingUp, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface RoleStyle {
  label: string;
  title: string;
  icon: LucideIcon;
  container: string;
  iconWrap: string;
  dot: string;
}

const ROLE_STYLES: Record<UserRole, RoleStyle> = {
  REVIEWER: {
    label: "Reviewer",
    title: "Can approve or reject pending changes",
    icon: ShieldCheck,
    container:
      "border-[#53604a]/40 bg-[#222822] text-[#edeae3] shadow-[0_1px_2px_rgba(34,40,34,0.18)]",
    iconWrap: "bg-sage/25 text-[#d7dfd0]",
    dot: "bg-[#c58f72]",
  },
  DESIGNER: {
    label: "Designer",
    title: "Can upload brief revisions and run comparisons",
    icon: PenTool,
    container: "border-clay/60 bg-clay-soft text-clay-strong shadow-xs",
    iconWrap: "bg-clay/20 text-clay-strong",
    dot: "bg-clay-strong",
  },
  MARKETING: {
    label: "Marketing",
    title: "Views approved updates and marketing alerts",
    icon: Megaphone,
    container: "border-sage/60 bg-sage-soft text-sage-strong shadow-xs",
    iconWrap: "bg-sage/20 text-sage-strong",
    dot: "bg-sage-strong",
  },
  SALES: {
    label: "Sales",
    title: "Views approved updates and sales alerts",
    icon: TrendingUp,
    container: "border-border bg-surface-subtle text-text-primary shadow-xs",
    iconWrap: "bg-surface text-text-secondary",
    dot: "bg-sage",
  },
};

export interface RoleBadgeProps {
  role: UserRole;
  className?: string;
}

export function RoleBadge({ role, className }: RoleBadgeProps) {
  const style = ROLE_STYLES[role] ?? ROLE_STYLES.SALES;
  const Icon = style.icon;

  return (
    <span
      title={style.title}
      aria-label={`Signed in role: ${style.label}`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-2.5 text-xs font-semibold tracking-wide transition-colors",
        style.container,
        className,
      )}
    >
      <span
        className={cn(
          "inline-flex h-5 w-5 items-center justify-center rounded-full",
          style.iconWrap,
        )}
      >
        <Icon className="h-3 w-3" aria-hidden="true" />
      </span>
      <span>{style.label}</span>
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} aria-hidden="true" />
    </span>
  );
}
