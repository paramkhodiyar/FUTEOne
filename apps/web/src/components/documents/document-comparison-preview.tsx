"use client";

import type { DocumentVersionDetail } from "@briefline/contracts";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { VersionPreviewPane } from "./version-preview-pane";

export interface DocumentComparisonPreviewProps {
  oldVersion: DocumentVersionDetail | null;
  newVersion: DocumentVersionDetail;
}

/**
 * Responsive document preview:
 * - Desktop/tablet (`md:`+): side-by-side 2-column CSS Grid.
 * - Mobile (`<md`): segmented Old / New tab switcher so text stays readable.
 */
export function DocumentComparisonPreview({
  oldVersion,
  newVersion,
}: DocumentComparisonPreviewProps) {
  const [activeMobilePane, setActiveMobilePane] = useState<"old" | "new">("new");

  if (!oldVersion) {
    return (
      <VersionPreviewPane label="Latest" version={newVersion} badgeVariant="approved" />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        role="tablist"
        aria-label="Choose document version to preview"
        className="grid grid-cols-2 rounded-md border border-border bg-surface-subtle p-1 md:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeMobilePane === "old"}
          onClick={() => setActiveMobilePane("old")}
          className={cn(
            "rounded-sm px-3 py-1.5 text-xs font-medium transition-colors",
            activeMobilePane === "old"
              ? "bg-surface text-text-primary shadow-xs"
              : "text-text-secondary hover:text-text-primary",
          )}
        >
          Previous (v{oldVersion.versionNumber})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeMobilePane === "new"}
          onClick={() => setActiveMobilePane("new")}
          className={cn(
            "rounded-sm px-3 py-1.5 text-xs font-medium transition-colors",
            activeMobilePane === "new"
              ? "bg-surface text-text-primary shadow-xs"
              : "text-text-secondary hover:text-text-primary",
          )}
        >
          New (v{newVersion.versionNumber})
        </button>
      </div>

      <div className="md:hidden">
        {activeMobilePane === "old" ? (
          <VersionPreviewPane label="Previous" version={oldVersion} badgeVariant="neutral" />
        ) : (
          <VersionPreviewPane label="New" version={newVersion} badgeVariant="pending" />
        )}
      </div>

      <div className="hidden gap-4 md:grid md:grid-cols-2">
        <VersionPreviewPane label="Previous" version={oldVersion} badgeVariant="neutral" />
        <VersionPreviewPane label="New" version={newVersion} badgeVariant="pending" />
      </div>
    </div>
  );
}
