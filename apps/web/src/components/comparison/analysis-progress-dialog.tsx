"use client";

import { CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const STAGES = [
  "Comparing document text line by line…",
  "Analyzing semantic changes and affected teams…",
  "Verifying quotes against source briefs…",
] as const;

export interface AnalysisProgressDialogProps {
  open: boolean;
  versionLabel: string;
}

export function AnalysisProgressDialog({ open, versionLabel }: AnalysisProgressDialogProps) {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setStageIndex(0);
      return;
    }

    const t1 = window.setTimeout(() => setStageIndex(1), 650);
    const t2 = window.setTimeout(() => setStageIndex(2), 1450);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open]);

  return (
    <Dialog open={open}>
      <DialogContent
        className="max-w-sm text-center [&>button]:hidden"
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <div className="flex flex-col items-center gap-4 py-3">
          <div className="relative flex h-16 w-16 items-center justify-center">
            <svg viewBox="0 0 64 64" className="h-16 w-16 animate-futeone-orbit" fill="none">
              <circle
                cx="32"
                cy="32"
                r="28"
                stroke="#dedad1"
                strokeWidth="2.5"
                strokeDasharray="10 8"
              />
              <circle cx="32" cy="4" r="3.5" fill="#c58f72" />
            </svg>
            <div className="absolute flex h-10 w-10 items-center justify-center rounded-full bg-sage-soft">
              <span className="h-3.5 w-3.5 rounded-full bg-sage-strong animate-futeone-pulse-soft" />
            </div>
          </div>

          <div className="space-y-1">
            <DialogTitle className="text-lg">Analyzing revision</DialogTitle>
            <DialogDescription>
              Tracing differences for <strong className="text-text-primary">{versionLabel}</strong>
            </DialogDescription>
          </div>

          <ul className="w-full space-y-2 rounded-md border border-border bg-canvas px-3.5 py-3 text-left">
            {STAGES.map((label, index) => {
              const done = index < stageIndex;
              const active = index === stageIndex;
              return (
                <li
                  key={label}
                  className={
                    done
                      ? "flex items-center gap-2 text-xs font-medium text-sage-strong transition-colors"
                      : active
                        ? "flex items-center gap-2 text-xs font-medium text-text-primary transition-colors"
                        : "flex items-center gap-2 text-xs text-text-secondary/60 transition-colors"
                  }
                >
                  {done ? (
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0 text-sage-strong"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className={
                        active
                          ? "h-2 w-2 shrink-0 rounded-full bg-clay-strong animate-futeone-pulse-soft ml-0.5 mr-1"
                          : "h-1.5 w-1.5 shrink-0 rounded-full bg-border ml-1 mr-1"
                      }
                    />
                  )}
                  <span>{label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  );
}
