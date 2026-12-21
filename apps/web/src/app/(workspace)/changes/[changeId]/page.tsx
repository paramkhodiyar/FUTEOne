"use client";

import type { ChangeDetail } from "@futeone/contracts";
import { ArrowLeft, CheckCircle2, History, XCircle } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ChangeDecisionActions } from "@/components/changes/change-decision-actions";
import { DetectedChangeCard } from "@/components/comparison/detected-change-card";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/state-feedback";
import { SuccessDialog } from "@/components/ui/success-dialog";
import { apiRequest } from "@/lib/api-client";

export default function ChangeDetailPage() {
  const params = useParams<{ changeId: string }>();
  const changeId = params.changeId;

  const [detail, setDetail] = useState<ChangeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successDialog, setSuccessDialog] = useState<{
    open: boolean;
    variant: "approved" | "rejected";
    title: string;
    description: string;
  }>({ open: false, variant: "approved", title: "", description: "" });

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ChangeDetail>(`/changes/${changeId}`);
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load change details.");
    } finally {
      setLoading(false);
    }
  }, [changeId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="flex flex-col gap-4">
        <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
          <Link href="/changes">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to changes
          </Link>
        </Button>
        <ErrorState
          title="Change unavailable"
          description={error ?? "This change could not be found."}
          action={
            <Button variant="secondary" size="sm" onClick={() => void loadDetail()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
          <Link href="/changes">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to changes
          </Link>
        </Button>

        <PageHeader
          eyebrow={`${detail.projectName} · v${detail.oldVersionNumber} → v${detail.newVersionNumber}`}
          title={detail.field}
          description={`Source files: ${detail.oldFileName} → ${detail.newFileName}`}
          className="mb-0"
          actions={
            <Button asChild variant="outline" size="sm">
              <Link href={`/comparisons/${detail.comparisonId}`}>Inspect comparison</Link>
            </Button>
          }
        />
      </div>

      <DetectedChangeCard
        change={detail}
        oldVersionLabel={`v${detail.oldVersionNumber}`}
        newVersionLabel={`v${detail.newVersionNumber}`}
        actionSlot={
          <ChangeDecisionActions
            changeId={detail.id}
            fieldLabel={detail.field}
            reviewStatus={detail.reviewStatus}
            onDecided={(updated) => {
              setDetail(updated);
              const isApproved = updated.reviewStatus === "APPROVED";
              setSuccessDialog({
                open: true,
                variant: isApproved ? "approved" : "rejected",
                title: isApproved ? "Change approved" : "Change rejected",
                description: isApproved
                  ? `"${updated.field}" is now published and affected teams have been notified.`
                  : `Your feedback on "${updated.field}" has been sent to the Designer.`,
              });
            }}
          />
        }
      />

      <SuccessDialog
        open={successDialog.open}
        variant={successDialog.variant}
        title={successDialog.title}
        description={successDialog.description}
        onOpenChange={(open) => setSuccessDialog((prev) => ({ ...prev, open }))}
      />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-text-secondary" aria-hidden="true" />
            <CardTitle>Decision history</CardTitle>
          </div>
          <CardDescription>
            Append-only audit record of Reviewer decisions on this change.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {detail.decisions.length === 0 ? (
            <p className="text-sm text-text-secondary">
              No Reviewer decision recorded yet. This change remains pending.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {detail.decisions.map((decision) => (
                <li key={decision.id} className="flex flex-col gap-2 bg-surface px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={decision.decision === "APPROVED" ? "approved" : "error"}>
                        {decision.decision === "APPROVED" ? (
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                        )}
                        {decision.decision}
                      </Badge>
                      <span className="font-medium text-text-primary">{decision.reviewerName}</span>
                    </div>
                    <span className="text-xs text-text-secondary">
                      {new Date(decision.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {decision.comment ? (
                    <p className="rounded-md bg-canvas px-3 py-2 text-xs text-text-primary">
                      {decision.comment}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
