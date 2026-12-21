import type { DetectedChangeRecord } from "@futeone/contracts";
import { ArrowRight, CheckCircle2, Clock, Sparkles, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

const KIND_LABELS: Record<DetectedChangeRecord["changeKind"], string> = {
  ADDED: "Added",
  REMOVED: "Removed",
  MODIFIED: "Modified",
};

const DEPARTMENT_LABELS: Record<string, string> = {
  DESIGN: "Design",
  MARKETING: "Marketing",
  SALES: "Sales",
};

export interface DetectedChangeCardProps {
  change: DetectedChangeRecord;
  oldVersionLabel: string;
  newVersionLabel: string;
  eyebrow?: ReactNode;
  secondaryActions?: ReactNode;
  actionSlot?: ReactNode;
}

export function DetectedChangeCard({
  change,
  oldVersionLabel,
  newVersionLabel,
  eyebrow,
  secondaryActions,
  actionSlot,
}: DetectedChangeCardProps) {
  return (
    <Card className="min-w-0">
      <CardHeader className="border-b border-border pb-3">
        {eyebrow ? (
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-text-secondary">
            {eyebrow}
          </div>
        ) : null}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <CardTitle className="text-base">{change.field}</CardTitle>
            <Badge variant="neutral">{KIND_LABELS[change.changeKind]}</Badge>
            <Badge variant={change.impactType === "INFERRED" ? "inferred" : "neutral"}>
              {change.impactType === "INFERRED" ? (
                <Sparkles className="h-3 w-3" aria-hidden="true" />
              ) : null}
              {change.impactType === "INFERRED" ? "Inferred impact" : "Explicit change"}
            </Badge>
          </div>

          <Badge
            variant={
              change.reviewStatus === "APPROVED"
                ? "approved"
                : change.reviewStatus === "REJECTED"
                  ? "error"
                  : "pending"
            }
          >
            {change.reviewStatus === "APPROVED" ? (
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            ) : change.reviewStatus === "REJECTED" ? (
              <XCircle className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Clock className="h-3 w-3" aria-hidden="true" />
            )}
            {change.reviewStatus === "APPROVED"
              ? "Approved"
              : change.reviewStatus === "REJECTED"
                ? "Rejected"
                : "Pending review"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4 pt-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center">
          <div className="rounded-md border border-border bg-canvas p-3">
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-text-secondary">
              Previous ({oldVersionLabel})
            </p>
            <p className="break-words text-sm text-text-primary">
              {change.oldValue ?? <span className="italic text-text-secondary">Not present</span>}
            </p>
          </div>

          <ArrowRight className="hidden h-4 w-4 text-text-secondary md:block" aria-hidden="true" />

          <div className="rounded-md border border-border bg-sage-soft/50 p-3">
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-text-secondary">
              New ({newVersionLabel})
            </p>
            <p className="break-words text-sm font-medium text-text-primary">
              {change.newValue ?? <span className="italic text-text-secondary">Removed</span>}
            </p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md bg-surface-subtle/70 p-3">
            <p className="mb-1 text-xs font-medium text-text-secondary">
              Evidence · {oldVersionLabel}
            </p>
            <p className="break-words font-mono text-xs text-text-primary">
              {change.evidence.old || "—"}
            </p>
          </div>
          <div className="rounded-md bg-surface-subtle/70 p-3">
            <p className="mb-1 text-xs font-medium text-text-secondary">
              Evidence · {newVersionLabel}
            </p>
            <p className="break-words font-mono text-xs text-text-primary">
              {change.evidence.new || "—"}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium text-text-secondary">Suggested action</p>
            <p className="mt-0.5 text-sm text-text-primary">{change.suggestedAction}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {change.affectedDepartments.map((dept) => (
              <Badge key={dept} variant="neutral">
                {DEPARTMENT_LABELS[dept] ?? dept}
              </Badge>
            ))}
          </div>
        </div>
      </CardContent>

      <CardFooter className="flex-col items-stretch justify-between gap-3 border-t border-border bg-canvas/40 pt-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs text-text-secondary">
            <CheckCircle2 className="h-3.5 w-3.5 text-sage-strong" aria-hidden="true" />
            {change.evidenceVerified ? "Source evidence verified" : "Unverified evidence"}
          </span>
          {secondaryActions ? (
            <div className="flex flex-wrap items-center gap-2 sm:border-l sm:border-border sm:pl-2.5">
              {secondaryActions}
            </div>
          ) : null}
        </div>
        {actionSlot ? <div className="flex flex-wrap items-center gap-2">{actionSlot}</div> : null}
      </CardFooter>
    </Card>
  );
}
