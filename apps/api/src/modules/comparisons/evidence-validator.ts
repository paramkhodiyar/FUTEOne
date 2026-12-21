import type { AiComparisonOutput, AiDetectedChange, DiffLine } from "@futeone/contracts";

function normalizeForMatch(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

export interface ValidatedDetectedChange extends AiDetectedChange {
  evidenceVerified: boolean;
}

export interface EvidenceValidationResult {
  validChanges: ValidatedDetectedChange[];
  rejectedCount: number;
  rejectionReasons: string[];
}

function matchesAnyLine(needle: string, lines: string[]): boolean {
  if (!needle) {
    return false;
  }
  return lines.some((line) => line.includes(needle) || needle.includes(line));
}

export function validateDetectedChangesEvidence(
  output: AiComparisonOutput,
  oldText: string,
  newText: string,
  diffLines: DiffLine[] = [],
): EvidenceValidationResult {
  const normalizedOld = normalizeForMatch(oldText);
  const normalizedNew = normalizeForMatch(newText);

  const removedLines = diffLines
    .filter((line) => line.type === "removed")
    .map((line) => normalizeForMatch(line.value))
    .filter(Boolean);
  const addedLines = diffLines
    .filter((line) => line.type === "added")
    .map((line) => normalizeForMatch(line.value))
    .filter(Boolean);
  const hasDiffContext = diffLines.length > 0;

  const validChanges: ValidatedDetectedChange[] = [];
  const rejectionReasons: string[] = [];

  for (const change of output.changes) {
    const oldVal = change.oldValue ? normalizeForMatch(change.oldValue) : "";
    const newVal = change.newValue ? normalizeForMatch(change.newValue) : "";
    const oldEvidence = normalizeForMatch(change.evidence.old);
    const newEvidence = normalizeForMatch(change.evidence.new);

    if (change.changeKind === "MODIFIED" && (!oldVal || !newVal || oldVal === newVal)) {
      rejectionReasons.push(
        `${change.field}: modified change requires distinct old and new values.`,
      );
      continue;
    }

    if (change.changeKind === "ADDED" && !newVal) {
      rejectionReasons.push(`${change.field}: added change requires a new value.`);
      continue;
    }

    if (change.changeKind === "REMOVED" && !oldVal) {
      rejectionReasons.push(`${change.field}: removed change requires an old value.`);
      continue;
    }

    const oldMatches = oldEvidence.length > 0 && normalizedOld.includes(oldEvidence);
    const newMatches = newEvidence.length > 0 && normalizedNew.includes(newEvidence);

    if (change.changeKind === "MODIFIED") {
      if (!oldMatches || !newMatches) {
        rejectionReasons.push(`${change.field}: quoted evidence was not found in both versions.`);
        continue;
      }
      if (
        hasDiffContext &&
        (!matchesAnyLine(oldEvidence, removedLines) || !matchesAnyLine(newEvidence, addedLines))
      ) {
        rejectionReasons.push(
          `${change.field}: quoted lines did not change in the deterministic diff.`,
        );
        continue;
      }
    } else if (change.changeKind === "ADDED") {
      if (!newMatches) {
        rejectionReasons.push(
          `${change.field}: new evidence quote was not found in the new version.`,
        );
        continue;
      }
      if (hasDiffContext && !matchesAnyLine(newEvidence, addedLines)) {
        rejectionReasons.push(
          `${change.field}: quoted line was not added in the deterministic diff.`,
        );
        continue;
      }
    } else {
      if (!oldMatches) {
        rejectionReasons.push(
          `${change.field}: old evidence quote was not found in the previous version.`,
        );
        continue;
      }
      if (hasDiffContext && !matchesAnyLine(oldEvidence, removedLines)) {
        rejectionReasons.push(
          `${change.field}: quoted line was not removed in the deterministic diff.`,
        );
        continue;
      }
    }

    validChanges.push({
      ...change,
      oldValue: change.changeKind === "ADDED" ? null : change.oldValue,
      newValue: change.changeKind === "REMOVED" ? null : change.newValue,
      affectedDepartments: Array.from(new Set(change.affectedDepartments)),
      evidenceVerified: true,
    });
  }

  return {
    validChanges,
    rejectedCount: rejectionReasons.length,
    rejectionReasons,
  };
}
