"use client";

import type { ChangeDetail, ReviewDecisionType, ReviewStatus } from "@futeone/contracts";
import { CheckCircle2, XCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-provider";
import { ReviewDecisionDialog } from "./review-decision-dialog";

export interface ChangeDecisionActionsProps {
  changeId: string;
  fieldLabel: string;
  reviewStatus: ReviewStatus;
  onDecided: (updated: ChangeDetail) => void;
}

export function ChangeDecisionActions({
  changeId,
  fieldLabel,
  reviewStatus,
  onDecided,
}: ChangeDecisionActionsProps) {
  const { can } = useAuth();
  const [activeDecision, setActiveDecision] = useState<ReviewDecisionType | null>(null);

  if (reviewStatus !== "PENDING" || !can("change:approve")) {
    return null;
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setActiveDecision("REJECTED")}
      >
        <XCircle className="h-3.5 w-3.5 text-error" aria-hidden="true" />
        Reject
      </Button>
      <Button type="button" size="sm" onClick={() => setActiveDecision("APPROVED")}>
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Approve
      </Button>

      <ReviewDecisionDialog
        changeId={changeId}
        fieldLabel={fieldLabel}
        decision={activeDecision}
        onOpenChange={(open) => {
          if (!open) {
            setActiveDecision(null);
          }
        }}
        onSuccess={onDecided}
      />
    </>
  );
}
