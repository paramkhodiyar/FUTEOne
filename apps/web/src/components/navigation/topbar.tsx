import type { ReactNode } from "react";

export interface TopbarProps {
  orgName?: string;
  contextLabel?: string;
  rightSlot?: ReactNode;
}

export function Topbar({ orgName = "Workspace", contextLabel, rightSlot }: TopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-border bg-surface/95 px-4 backdrop-blur-xs sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-sage-strong text-xs font-semibold text-white md:hidden"
        >
          B
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-text-primary md:hidden">Briefline</p>
          <p className="truncate text-xs text-text-secondary md:text-sm md:font-medium md:text-text-primary">
            {orgName}
            {contextLabel ? (
              <span className="font-normal text-text-secondary"> · {contextLabel}</span>
            ) : null}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">{rightSlot}</div>
    </header>
  );
}
