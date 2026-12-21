"use client";

import type {
  AiDetectedChange,
  ChangeKind,
  Department,
  DiffLine,
  ImpactType,
} from "@briefline/contracts";
import { Plus, Trash2, Wand2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const ALL_DEPARTMENTS: readonly Department[] = ["DESIGN", "MARKETING", "SALES"];

function createEmptyEntry(): AiDetectedChange {
  return {
    field: "",
    changeKind: "MODIFIED",
    oldValue: "",
    newValue: "",
    evidence: { old: "", new: "" },
    affectedDepartments: ["MARKETING", "SALES"],
    suggestedAction: "",
    impactType: "EXPLICIT",
  };
}

function buildPrefillFromDiff(diffLines: DiffLine[]): AiDetectedChange[] {
  const removed = diffLines.filter((line) => line.type === "removed" && line.value.trim());
  const added = diffLines.filter((line) => line.type === "added" && line.value.trim());
  const count = Math.max(removed.length, added.length);
  if (count === 0) {
    return [createEmptyEntry()];
  }

  const entries: AiDetectedChange[] = [];
  for (let i = 0; i < count; i++) {
    const oldLine = removed[i]?.value.trim() ?? "";
    const newLine = added[i]?.value.trim() ?? "";
    const changeKind: ChangeKind =
      oldLine && newLine ? "MODIFIED" : newLine ? "ADDED" : "REMOVED";
    const sample = newLine || oldLine;
    const colonIdx = sample.indexOf(":");
    const field = colonIdx > 0 ? sample.slice(0, colonIdx).trim() : `Change ${i + 1}`;
    const oldValue =
      changeKind === "ADDED"
        ? null
        : (oldLine.includes(":") ? oldLine.slice(oldLine.indexOf(":") + 1) : oldLine)
            .trim()
            .replace(/\.$/, "");
    const newValue =
      changeKind === "REMOVED"
        ? null
        : (newLine.includes(":") ? newLine.slice(newLine.indexOf(":") + 1) : newLine)
            .trim()
            .replace(/\.$/, "");

    entries.push({
      field,
      changeKind,
      oldValue,
      newValue,
      evidence: { old: oldLine, new: newLine },
      affectedDepartments: ["DESIGN", "MARKETING"],
      suggestedAction: `Update ${field.toLowerCase()} references and review downstream impact.`,
      impactType: "EXPLICIT",
    });
  }
  return entries;
}

export interface ManualChangeFormProps {
  diffLines: DiffLine[];
  submitting: boolean;
  onSubmit: (changes: AiDetectedChange[], summary?: string) => Promise<void>;
}

export function ManualChangeForm({ diffLines, submitting, onSubmit }: ManualChangeFormProps) {
  const [entries, setEntries] = useState<AiDetectedChange[]>(() => buildPrefillFromDiff(diffLines));
  const [summary, setSummary] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  function updateEntry(index: number, patch: Partial<AiDetectedChange>) {
    setEntries((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  }

  function updateEvidence(index: number, side: "old" | "new", value: string) {
    setEntries((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, evidence: { ...item.evidence, [side]: value } } : item,
      ),
    );
  }

  function toggleDepartment(index: number, dept: Department) {
    setEntries((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) {
          return item;
        }
        const exists = item.affectedDepartments.includes(dept);
        const next = exists
          ? item.affectedDepartments.filter((d) => d !== dept)
          : [...item.affectedDepartments, dept];
        return { ...item, affectedDepartments: next.length > 0 ? next : item.affectedDepartments };
      }),
    );
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);

    const normalized = entries.map((entry) => ({
      ...entry,
      field: entry.field.trim(),
      oldValue: entry.changeKind === "ADDED" ? null : (entry.oldValue ?? "").trim() || null,
      newValue: entry.changeKind === "REMOVED" ? null : (entry.newValue ?? "").trim() || null,
      evidence: {
        old: entry.evidence.old.trim(),
        new: entry.evidence.new.trim(),
      },
      suggestedAction: entry.suggestedAction.trim(),
    }));

    if (normalized.some((e) => !e.field || !e.suggestedAction)) {
      setLocalError("Every change requires a field name and suggested action.");
      return;
    }

    await onSubmit(normalized, summary.trim() || undefined);
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>Manual verification</CardTitle>
            <CardDescription>
              Log verified changes directly from the deterministic diff. Server checks confirm
              every quote matches the source briefs before queuing for Reviewer approval.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEntries(buildPrefillFromDiff(diffLines))}
            disabled={submitting}
          >
            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
            Prefill from diff
          </Button>
        </div>
      </CardHeader>

      <form onSubmit={handleFormSubmit} noValidate>
        <CardContent className="flex flex-col gap-5">
          {localError ? (
            <p
              role="alert"
              className="rounded-md border border-error/40 bg-error-soft px-3 py-2 text-xs font-medium text-error"
            >
              {localError}
            </p>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="manual-summary">Summary (optional)</Label>
            <Input
              id="manual-summary"
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="e.g. Verified three updates between v1 and v2."
              disabled={submitting}
            />
          </div>

          <div className="flex flex-col gap-4">
            {entries.map((entry, index) => (
              <div
                key={index}
                className="flex flex-col gap-3 rounded-md border border-border bg-canvas p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-text-primary">Change {index + 1}</p>
                  {entries.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setEntries((prev) => prev.filter((_, idx) => idx !== index))
                      }
                      disabled={submitting}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </Button>
                  ) : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`field-${index}`}>Field</Label>
                    <Input
                      id={`field-${index}`}
                      value={entry.field}
                      onChange={(e) => updateEntry(index, { field: e.target.value })}
                      disabled={submitting}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`kind-${index}`}>Type</Label>
                    <select
                      id={`kind-${index}`}
                      value={entry.changeKind}
                      onChange={(e) =>
                        updateEntry(index, { changeKind: e.target.value as ChangeKind })
                      }
                      disabled={submitting}
                      className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-text-primary"
                    >
                      <option value="MODIFIED">Modified</option>
                      <option value="ADDED">Added</option>
                      <option value="REMOVED">Removed</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`impact-${index}`}>Impact</Label>
                    <select
                      id={`impact-${index}`}
                      value={entry.impactType}
                      onChange={(e) =>
                        updateEntry(index, { impactType: e.target.value as ImpactType })
                      }
                      disabled={submitting}
                      className="h-9 rounded-md border border-border bg-surface px-3 text-sm text-text-primary"
                    >
                      <option value="EXPLICIT">Explicit</option>
                      <option value="INFERRED">Inferred</option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`oldval-${index}`}>Old value</Label>
                    <Input
                      id={`oldval-${index}`}
                      value={entry.oldValue ?? ""}
                      onChange={(e) => updateEntry(index, { oldValue: e.target.value })}
                      disabled={submitting || entry.changeKind === "ADDED"}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`newval-${index}`}>New value</Label>
                    <Input
                      id={`newval-${index}`}
                      value={entry.newValue ?? ""}
                      onChange={(e) => updateEntry(index, { newValue: e.target.value })}
                      disabled={submitting || entry.changeKind === "REMOVED"}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`evold-${index}`}>Evidence quote (previous)</Label>
                    <Input
                      id={`evold-${index}`}
                      value={entry.evidence.old}
                      onChange={(e) => updateEvidence(index, "old", e.target.value)}
                      disabled={submitting || entry.changeKind === "ADDED"}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`evnew-${index}`}>Evidence quote (new)</Label>
                    <Input
                      id={`evnew-${index}`}
                      value={entry.evidence.new}
                      onChange={(e) => updateEvidence(index, "new", e.target.value)}
                      disabled={submitting || entry.changeKind === "REMOVED"}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <Label htmlFor={`action-${index}`}>Suggested action</Label>
                  <Input
                    id={`action-${index}`}
                    value={entry.suggestedAction}
                    onChange={(e) => updateEntry(index, { suggestedAction: e.target.value })}
                    disabled={submitting}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-text-secondary">
                    Affected departments:
                  </span>
                  {ALL_DEPARTMENTS.map((dept) => {
                    const active = entry.affectedDepartments.includes(dept);
                    return (
                      <button
                        key={dept}
                        type="button"
                        onClick={() => toggleDepartment(index, dept)}
                        disabled={submitting}
                        className={
                          active
                            ? "rounded-sm border border-sage/60 bg-sage-soft px-2 py-0.5 text-xs font-medium text-sage-strong"
                            : "rounded-sm border border-border bg-surface px-2 py-0.5 text-xs font-medium text-text-secondary"
                        }
                      >
                        {dept}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEntries((prev) => [...prev, createEmptyEntry()])}
              disabled={submitting}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add change row
            </Button>

            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? "Verifying and saving..." : "Save verified changes for review"}
            </Button>
          </div>
        </CardContent>
      </form>
    </Card>
  );
}
