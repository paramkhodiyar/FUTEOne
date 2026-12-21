"use client";

import type { ChangeDetail, ReviewDecisionType } from "@futeone/contracts";
import { CheckCircle2, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth/auth-provider";
import { ApiClientError, apiRequest } from "@/lib/api-client";

export interface ReviewDecisionDialogProps {
  changeId: string;
  fieldLabel: string;
  decision: ReviewDecisionType | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: (updated: ChangeDetail) => void;
}

export function ReviewDecisionDialog({
  changeId,
  fieldLabel,
  decision,
  onOpenChange,
  onSuccess,
}: ReviewDecisionDialogProps) {
  const { session } = useAuth();
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requireComment =
    decision === "REJECTED" || session?.organisation.settings.requireDecisionComment === true;

  async function handleConfirm() {
    if (!decision) {
      return;
    }

    const trimmed = comment.trim();
    if (requireComment && !trimmed) {
      setError(
        decision === "REJECTED"
          ? "Please add a reason for rejecting this change."
          : "A comment is required by your organisation's approval settings.",
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const endpoint =
        decision === "APPROVED" ? `/changes/${changeId}/approve` : `/changes/${changeId}/reject`;
      const updated = await apiRequest<ChangeDetail>(endpoint, {
        method: "POST",
        body: { comment: trimmed || undefined },
      });

      toast.success(
        decision === "APPROVED" ? `Approved "${fieldLabel}".` : `Rejected "${fieldLabel}".`,
      );
      setComment("");
      onOpenChange(false);
      onSuccess(updated);
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : "Could not record your decision.";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={decision !== null}
      onOpenChange={(open) => {
        if (!submitting) {
          setError(null);
          onOpenChange(open);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {decision === "APPROVED" ? (
              <CheckCircle2 className="h-4 w-4 text-sage-strong" aria-hidden="true" />
            ) : (
              <XCircle className="h-4 w-4 text-error" aria-hidden="true" />
            )}
            {decision === "APPROVED" ? "Approve change" : "Reject change"}
          </DialogTitle>
          <DialogDescription>
            {decision === "APPROVED"
              ? `Approving "${fieldLabel}" publishes it to affected teams and notifies them immediately.`
              : `Rejecting "${fieldLabel}" keeps it out of the approved feed and notifies the Designer with your feedback.`}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Label htmlFor="review-comment">
            Comment {requireComment ? "(required)" : "(optional)"}
          </Label>
          <Textarea
            id="review-comment"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder={
              decision === "APPROVED"
                ? "Note rationale or next steps for affected teams."
                : "Explain why this change cannot be approved."
            }
            disabled={submitting}
            maxLength={1000}
          />
          {error ? (
            <p role="alert" className="text-xs font-medium text-error">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={decision === "REJECTED" ? "destructive" : "default"}
            size="sm"
            onClick={() => void handleConfirm()}
            disabled={submitting}
          >
            {submitting
              ? "Saving..."
              : decision === "APPROVED"
                ? "Confirm approval"
                : "Confirm rejection"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
