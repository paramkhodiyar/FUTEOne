import type { AiComparisonOutput, AiDetectedChange } from "@briefline/contracts";

function normalizeForMatch(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

export interface ValidatedDetectedChange extends AiDetectedChange {
  evidenceVerified: boolean;
}

export interface EvidenceValidationResult {
  validChanges: ValidatedDetectedChange[];
  rejectedCount: number;
}

/**
 * Guards against hallucinated or unchanged AI outputs before anything enters human review.
 * - Rejects MODIFIED entries whose oldValue and newValue are identical.
 * - Rejects entries whose quoted evidence cannot be traced to the source version text(s).
 * - Deduplicates affectedDepartments.
 */
export function validateDetectedChangesEvidence(
  output: AiComparisonOutput,
  oldText: string,
  newText: string,
): EvidenceValidationResult {
  const normalizedOld = normalizeForMatch(oldText);
  const normalizedNew = normalizeForMatch(newText);

  const validChanges: ValidatedDetectedChange[] = [];
  let rejectedCount = 0;

  for (const change of output.changes) {
    const oldVal = change.oldValue ? normalizeForMatch(change.oldValue) : "";
    const newVal = change.newValue ? normalizeForMatch(change.newValue) : "";

    if (change.changeKind === "MODIFIED" && oldVal === newVal) {
      rejectedCount++;
      continue;
    }

    const oldEvidence = normalizeForMatch(change.evidence.old);
    const newEvidence = normalizeForMatch(change.evidence.new);

    const oldMatches = oldEvidence.length > 0 && normalizedOld.includes(oldEvidence);
    const newMatches = newEvidence.length > 0 && normalizedNew.includes(newEvidence);

    let evidenceVerified = false;
    if (change.changeKind === "MODIFIED") {
      evidenceVerified = oldMatches && newMatches;
    } else if (change.changeKind === "ADDED") {
      evidenceVerified = newMatches;
    } else {
      evidenceVerified = oldMatches;
    }

    if (!evidenceVerified) {
      rejectedCount++;
      continue;
    }

    const uniqueDepartments = Array.from(new Set(change.affectedDepartments));
    validChanges.push({
      ...change,
      affectedDepartments: uniqueDepartments,
      evidenceVerified: true,
    });
  }

  return { validChanges, rejectedCount };
}
