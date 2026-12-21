import { Flag } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const PRIORITY_META: Record<
  number,
  { label: string; variant: "error" | "pending" | "neutral"; title: string }
> = {
  1: { label: "P1 · Highest", variant: "error", title: "Priority 1 — Top urgency" },
  2: { label: "P2 · Medium", variant: "pending", title: "Priority 2 — Normal urgency" },
  3: { label: "P3 · Standard", variant: "neutral", title: "Priority 3 — Standard urgency" },
};

export function PriorityBadge({ priority }: { priority: number }) {
  const meta = PRIORITY_META[priority] ?? PRIORITY_META[3]!;
  return (
    <Badge variant={meta.variant} title={meta.title}>
      <Flag className="h-3 w-3" aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}
