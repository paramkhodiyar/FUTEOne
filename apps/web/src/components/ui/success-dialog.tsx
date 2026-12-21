"use client";

import { useEffect } from "react";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";

export interface SuccessDialogProps {
  open: boolean;
  title: string;
  description: string;
  variant?: "approved" | "rejected";
  autoCloseMs?: number;
  onOpenChange: (open: boolean) => void;
}

export function SuccessDialog({
  open,
  title,
  description,
  variant = "approved",
  autoCloseMs = 1900,
  onOpenChange,
}: SuccessDialogProps) {
  useEffect(() => {
    if (!open || autoCloseMs <= 0) {
      return;
    }
    const timer = window.setTimeout(() => onOpenChange(false), autoCloseMs);
    return () => window.clearTimeout(timer);
  }, [open, autoCloseMs, onOpenChange]);

  const strokeColor = variant === "approved" ? "#53604a" : "#a64b43";
  const ringBg = variant === "approved" ? "#eaeee6" : "#f6e9e7";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm text-center">
        <div className="flex flex-col items-center gap-3 py-2">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-full"
            style={{ backgroundColor: ringBg }}
          >
            <svg viewBox="0 0 52 52" className="h-12 w-12" fill="none" aria-hidden="true">
              <circle
                cx="26"
                cy="26"
                r="22"
                stroke={strokeColor}
                strokeWidth="3"
                className="animate-futeone-circle"
              />
              {variant === "approved" ? (
                <path
                  d="M15 27 L23 35 L38 19"
                  stroke={strokeColor}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="animate-futeone-check"
                />
              ) : (
                <>
                  <path
                    d="M18 18 L34 34"
                    stroke={strokeColor}
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    className="animate-futeone-check"
                  />
                  <path
                    d="M34 18 L18 34"
                    stroke={strokeColor}
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    className="animate-futeone-check"
                  />
                </>
              )}
            </svg>
          </div>

          <div className="space-y-1">
            <DialogTitle className="text-lg">{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </div>

          <Button type="button" size="sm" variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
