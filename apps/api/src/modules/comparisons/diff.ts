import type { DiffLine } from "@briefline/contracts";
import { diffLines } from "diff";

/**
 * Computes a deterministic line-by-line diff between two normalized brief texts.
 */
export function computeDeterministicDiff(oldText: string, newText: string): DiffLine[] {
  const parts = diffLines(oldText, newText, { ignoreWhitespace: false });
  const lines: DiffLine[] = [];

  for (const part of parts) {
    const type: DiffLine["type"] = part.added
      ? "added"
      : part.removed
        ? "removed"
        : "unchanged";

    const rawLines = part.value.split("\n");
    // `diffLines` appends a trailing empty entry when a chunk ends with `\n`.
    if (rawLines.length > 1 && rawLines[rawLines.length - 1] === "") {
      rawLines.pop();
    }

    for (const line of rawLines) {
      lines.push({ type, value: line });
    }
  }

  return lines;
}

export function formatDiffSummaryForPrompt(diffLinesResult: DiffLine[]): string {
  const changedLines = diffLinesResult.filter((line) => line.type !== "unchanged");
  if (changedLines.length === 0) {
    return "(No textual differences detected.)";
  }
  return changedLines
    .map((line) => `${line.type === "added" ? "+" : "-"} ${line.value}`)
    .join("\n");
}
