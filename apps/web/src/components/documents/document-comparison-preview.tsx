"use client";

import type { DocumentVersionDetail } from "@futeone/contracts";
import { useState } from "react";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { VersionPreviewPane } from "./version-preview-pane";

export interface DocumentComparisonPreviewProps {
  oldVersion: DocumentVersionDetail | null;
  newVersion: DocumentVersionDetail;
}

export function DocumentComparisonPreview({
  oldVersion,
  newVersion,
}: DocumentComparisonPreviewProps) {
  const [activeMobilePane, setActiveMobilePane] = useState<"old" | "new">("new");

  if (!oldVersion) {
    return <VersionPreviewPane label="Latest" version={newVersion} badgeVariant="approved" />;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="md:hidden">
        <SegmentedTabs
          ariaLabel="Choose document version to preview"
          value={activeMobilePane}
          onChange={setActiveMobilePane}
          className="grid w-full grid-cols-2"
          options={[
            { label: `Previous (v${oldVersion.versionNumber})`, value: "old" },
            { label: `New (v${newVersion.versionNumber})`, value: "new" },
          ]}
        />
      </div>

      <div key={activeMobilePane} className="animate-futeone-page-enter md:hidden">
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
