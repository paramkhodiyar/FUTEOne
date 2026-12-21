import { Building, Building2, Home, Hotel, Landmark, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const BUILDING_ICONS: readonly LucideIcon[] = [Building2, Landmark, Hotel, Building, Home];

const ACCENT_STYLES: readonly string[] = [
  "border-sage/40 bg-sage-soft text-sage-strong",
  "border-clay/45 bg-clay-soft text-clay-strong",
  "border-border bg-surface-subtle text-text-primary",
];

function hashSlug(slug: string): number {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export interface ProjectIconProps {
  slug: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function ProjectIcon({ slug, size = "md", className }: ProjectIconProps) {
  const hash = hashSlug(slug);
  const Icon = BUILDING_ICONS[hash % BUILDING_ICONS.length]!;
  const accent = ACCENT_STYLES[hash % ACCENT_STYLES.length]!;

  const sizeClasses =
    size === "sm"
      ? "h-8 w-8 rounded-md"
      : size === "lg"
        ? "h-11 w-11 rounded-xl"
        : "h-10 w-10 rounded-lg";
  const iconSize = size === "sm" ? "h-4 w-4" : size === "lg" ? "h-5 w-5" : "h-5 w-5";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center border",
        sizeClasses,
        accent,
        className,
      )}
    >
      <Icon className={iconSize} />
    </span>
  );
}
