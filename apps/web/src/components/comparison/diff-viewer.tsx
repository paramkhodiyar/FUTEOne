import type { DiffLine } from "@futeone/contracts";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface DiffViewerProps {
  lines: DiffLine[];
  oldLabel: string;
  newLabel: string;
}

export function DiffViewer({ lines, oldLabel, newLabel }: DiffViewerProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
        <span>
          Line diff: <strong className="font-medium text-text-primary">{oldLabel}</strong> →{" "}
          <strong className="font-medium text-text-primary">{newLabel}</strong>
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="error">- Removed</Badge>
          <Badge variant="approved">+ Added</Badge>
          <Badge variant="neutral">Unchanged</Badge>
        </div>
      </div>

      <div className="max-h-[28rem] overflow-auto rounded-md border border-border bg-surface">
        <div className="min-w-0 divide-y divide-border/50 font-mono text-xs leading-relaxed">
          {lines.map((line, index) => (
            <div
              key={`${index}-${line.type}`}
              className={cn(
                "flex items-start gap-3 px-3 py-1.5",
                line.type === "added" && "bg-sage-soft text-sage-strong",
                line.type === "removed" && "bg-error-soft text-error",
                line.type === "unchanged" && "text-text-secondary",
              )}
            >
              <span
                aria-label={line.type}
                className="w-4 shrink-0 select-none text-center font-semibold"
              >
                {line.type === "added" ? "+" : line.type === "removed" ? "−" : " "}
              </span>
              <span className="min-w-0 whitespace-pre-wrap break-words">{line.value || " "}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
