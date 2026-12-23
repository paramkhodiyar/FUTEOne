"use client";

import type { ChangeDetail } from "@futeone/contracts";
import { Flag, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: 1, label: "P1", title: "Priority 1 — Highest" },
  { value: 2, label: "P2", title: "Priority 2 — Medium" },
  { value: 3, label: "P3", title: "Priority 3 — Standard" },
] as const;

export interface PrioritySelectorProps {
  changeId: string;
  value: number;
  onUpdated: (updated: ChangeDetail) => void;
  className?: string;
}

export function PrioritySelector({ changeId, value, onUpdated, className }: PrioritySelectorProps) {
  const [saving, setSaving] = useState(false);

  async function handleSelect(nextPriority: number) {
    if (nextPriority === value || saving) {
      return;
    }
    setSaving(true);
    try {
      const updated = await apiRequest<ChangeDetail>(`/changes/${changeId}/priority`, {
        method: "PATCH",
        body: { priority: nextPriority },
      });
      onUpdated(updated);
      toast.success(`Priority set to P${nextPriority}.`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not update priority.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="group"
      aria-label="Set change priority"
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-border bg-surface p-0.5",
        className,
      )}
    >
      <span className="inline-flex items-center px-1.5 text-text-secondary">
        {saving ? (
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
        ) : (
          <Flag className="h-3 w-3" aria-hidden="true" />
        )}
      </span>
      {OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            disabled={saving}
            title={opt.title}
            aria-pressed={active}
            onClick={() => void handleSelect(opt.value)}
            className={cn(
              "h-6 rounded-sm px-2 text-xs font-semibold transition-colors disabled:opacity-50",
              active
                ? opt.value === 1
                  ? "bg-error-soft text-error"
                  : opt.value === 2
                    ? "bg-clay-soft text-clay-strong"
                    : "bg-sage-soft text-sage-strong"
                : "text-text-secondary hover:bg-surface-subtle hover:text-text-primary",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
