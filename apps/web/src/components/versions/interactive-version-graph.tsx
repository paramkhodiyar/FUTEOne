"use client";

import type { ChangeListItem, ComparisonSummary, DocumentVersionSummary } from "@futeone/contracts";
import {
  CheckCircle2,
  Clock,
  Download,
  GitBranch,
  Loader2,
  Maximize2,
  MessageSquareText,
  Minus,
  Plus,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { formatBytes, formatFileTypeLabel } from "@/components/documents/version-preview-pane";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiClientError, downloadApiFile } from "@/lib/api-client";
import { cn } from "@/lib/utils";

export interface InteractiveVersionGraphProps {
  projectId: string;
  versions: DocumentVersionSummary[];
  comparisons: ComparisonSummary[];
  changes: ChangeListItem[];
  selectedVersionId: string | null;
  onSelectVersion: (versionId: string) => void;
}

type HoveredItem =
  | { kind: "version"; id: string; x: number; y: number }
  | { kind: "comparison"; id: string; x: number; y: number }
  | { kind: "change"; id: string; x: number; y: number }
  | null;

interface PlacedVersion {
  version: DocumentVersionSummary;
  x: number;
  y: number;
  isLatest: boolean;
}

interface PlacedEdge {
  id: string;
  from: PlacedVersion;
  to: PlacedVersion;
  comparison: ComparisonSummary | null;
  midX: number;
  midY: number;
}

interface PlacedChange {
  change: ChangeListItem;
  edgeId: string;
  anchorX: number;
  anchorY: number;
  x: number;
  y: number;
  side: "top" | "bottom";
  path: string;
}

const NODE_RADIUS = 30;
const MIN_SEGMENT_SPACING = 340;
const CANVAS_PAD_X = 120;
const SPINE_Y = 270;
const CANVAS_HEIGHT = 540;

function statusColors(status: ChangeListItem["reviewStatus"]) {
  if (status === "APPROVED") {
    return {
      stroke: "#53604a",
      fill: "#eaeee6",
      text: "#3a4533",
      dot: "#53604a",
    };
  }
  if (status === "REJECTED") {
    return {
      stroke: "#a64b43",
      fill: "#f6e9e7",
      text: "#7f342d",
      dot: "#a64b43",
    };
  }
  return {
    stroke: "#87553a",
    fill: "#f5ebe4",
    text: "#6c422c",
    dot: "#c58f72",
  };
}

function truncateLabel(text: string, max = 22): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function InteractiveVersionGraph({
  projectId,
  versions,
  comparisons,
  changes,
  selectedVersionId,
  onSelectVersion,
}: InteractiveVersionGraphProps) {
  const router = useRouter();
  const [hovered, setHovered] = useState<HoveredItem>(null);
  const [zoom, setZoom] = useState(1);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const layout = useMemo(() => {
    const ordered = [...versions].sort((a, b) => a.versionNumber - b.versionNumber);
    const latestNum = ordered[ordered.length - 1]?.versionNumber ?? 0;

    const placedVersions: PlacedVersion[] = ordered.map((version, idx) => ({
      version,
      x: CANVAS_PAD_X + idx * MIN_SEGMENT_SPACING,
      y: SPINE_Y,
      isLatest: version.versionNumber === latestNum,
    }));

    // Expand segment spacing dynamically so wide change fans never overlap pills.
    for (let i = 0; i < placedVersions.length - 1; i++) {
      const from = placedVersions[i]!;
      const to = placedVersions[i + 1]!;
      const comparison = comparisons.find(
        (c) => c.oldVersionId === from.version.id && c.newVersionId === to.version.id,
      );
      const edgeChanges = comparison
        ? changes.filter((ch) => ch.comparisonId === comparison.id)
        : [];
      const maxSideCount = Math.ceil(edgeChanges.length / 2);
      const neededWidth = Math.max(MIN_SEGMENT_SPACING, maxSideCount * 185 + 90);
      const delta = neededWidth - (to.x - from.x);
      if (delta > 0) {
        for (let j = i + 1; j < placedVersions.length; j++) {
          placedVersions[j]!.x += delta;
        }
      }
    }

    const versionById = new Map(placedVersions.map((p) => [p.version.id, p]));
    const edges: PlacedEdge[] = [];
    const placedChanges: PlacedChange[] = [];

    for (let i = 0; i < placedVersions.length - 1; i++) {
      const from = placedVersions[i]!;
      const to = placedVersions[i + 1]!;
      const comparison =
        comparisons.find(
          (c) => c.oldVersionId === from.version.id && c.newVersionId === to.version.id,
        ) ?? null;

      const midX = (from.x + to.x) / 2;
      const midY = SPINE_Y;
      const edgeId = comparison?.id ?? `edge-${from.version.id}-${to.version.id}`;

      edges.push({ id: edgeId, from, to, comparison, midX, midY });

      if (comparison) {
        const edgeChanges = changes.filter((ch) => ch.comparisonId === comparison.id);
        const topItems = edgeChanges.filter((_, idx) => idx % 2 === 0);
        const bottomItems = edgeChanges.filter((_, idx) => idx % 2 === 1);

        const placeFan = (items: ChangeListItem[], side: "top" | "bottom") => {
          const count = items.length;
          if (count === 0) return;
          const step = Math.min(182, Math.max(150, (to.x - from.x - 100) / Math.max(1, count)));
          const spread = (count - 1) * step;
          items.forEach((change, idx) => {
            const offsetX = count === 1 ? 0 : -spread / 2 + idx * step;
            const stagger = (idx % 2) * (side === "top" ? -52 : 52);
            const verticalBase = side === "top" ? -115 : 115;
            const x = midX + offsetX;
            const y = midY + verticalBase + stagger;
            const cy = midY + (side === "top" ? -64 : 64);
            const path = `M ${midX} ${midY + (side === "top" ? -18 : 18)} C ${midX} ${cy}, ${x} ${cy}, ${x} ${y + (side === "top" ? 16 : -16)}`;

            placedChanges.push({
              change,
              edgeId,
              anchorX: midX,
              anchorY: midY,
              x,
              y,
              side,
              path,
            });
          });
        };

        placeFan(topItems, "top");
        placeFan(bottomItems, "bottom");
      }
    }

    // Handle any cross-pair comparisons (e.g. v1 -> v3) as clean upper arcs
    const extraArcs = comparisons
      .filter(
        (c) =>
          !edges.some((e) => e.comparison?.id === c.id) &&
          versionById.has(c.oldVersionId) &&
          versionById.has(c.newVersionId),
      )
      .map((c) => {
        const from = versionById.get(c.oldVersionId)!;
        const to = versionById.get(c.newVersionId)!;
        const midX = (from.x + to.x) / 2;
        const arcY = 48;
        return {
          comparison: c,
          from,
          to,
          midX,
          arcY,
          path: `M ${from.x} ${from.y - NODE_RADIUS} Q ${midX} ${arcY}, ${to.x} ${to.y - NODE_RADIUS}`,
        };
      });

    const lastX = placedVersions[placedVersions.length - 1]?.x ?? CANVAS_PAD_X;
    const width = placedVersions.length <= 1 ? 460 : Math.max(780, lastX + CANVAS_PAD_X);

    return { placedVersions, edges, placedChanges, extraArcs, width };
  }, [versions, comparisons, changes]);

  async function handleDownload(version: DocumentVersionSummary) {
    setDownloadingId(version.id);
    try {
      await downloadApiFile(
        `/projects/${projectId}/versions/${version.id}/download`,
        version.fileName,
      );
      toast.success(`Downloaded ${version.fileName}`);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Download failed.");
    } finally {
      setDownloadingId(null);
    }
  }

  if (versions.length === 0) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-canvas px-6 text-center">
        <GitBranch className="mb-2 h-7 w-7 text-text-secondary" aria-hidden="true" />
        <p className="text-sm font-semibold text-text-primary">No revisions yet</p>
        <p className="mt-1 text-xs text-text-secondary">
          Upload a `.txt`, `.pdf`, or `.docx` brief inside this project to generate the live graph.
        </p>
      </div>
    );
  }

  const hoveredChangeObj =
    hovered?.kind === "change"
      ? (layout.placedChanges.find((p) => p.change.id === hovered.id) ?? null)
      : null;
  const hoveredVersionObj =
    hovered?.kind === "version"
      ? (layout.placedVersions.find((p) => p.version.id === hovered.id) ?? null)
      : null;
  const hoveredComparisonObj =
    hovered?.kind === "comparison" ? (comparisons.find((c) => c.id === hovered.id) ?? null) : null;

  const isHighlightedEdge = (edgeId: string, fromId: string, toId: string) => {
    if (!hovered) return true;
    if (hovered.kind === "comparison") return hovered.id === edgeId;
    if (hovered.kind === "change") return hoveredChangeObj?.edgeId === edgeId;
    return hovered.id === fromId || hovered.id === toId;
  };

  const isHighlightedChange = (pc: PlacedChange) => {
    if (!hovered) return true;
    if (hovered.kind === "change") return hovered.id === pc.change.id;
    if (hovered.kind === "comparison") return hovered.id === pc.edgeId;
    const edge = layout.edges.find((e) => e.id === pc.edgeId);
    return edge ? edge.from.version.id === hovered.id || edge.to.version.id === hovered.id : false;
  };

  const popoverLeftPct = hovered
    ? Math.min(72, Math.max(4, (hovered.x / layout.width) * 100 - 10))
    : 0;
  const popoverTop = hovered ? hovered.y < SPINE_Y : false;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-sage-strong bg-surface" />
            Version
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sage-strong" />
            Approved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-clay-strong" />
            Pending
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-error" />
            Rejected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-clay-strong" />
            Inferred
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-border bg-surface p-0.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.15) * 100) / 100))}
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <span className="min-w-[2.75rem] text-center font-mono text-[11px] text-text-secondary">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 w-6 p-0"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(1.35, Math.round((z + 0.15) * 100) / 100))}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-[11px]"
            aria-label="Reset zoom"
            onClick={() => setZoom(1)}
          >
            <Maximize2 className="h-3 w-3" aria-hidden="true" />
            Fit
          </Button>
        </div>
      </div>

      <div
        className="relative overflow-auto rounded-xl border border-border bg-canvas"
        style={{
          backgroundImage: "radial-gradient(#d8d3c8 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
        onMouseLeave={() => setHovered(null)}
      >
        <div
          className="relative mx-auto transition-all duration-200"
          style={{
            width: `${layout.width * zoom}px`,
            height: `${CANVAS_HEIGHT * zoom}px`,
            minWidth: "100%",
          }}
        >
          <svg
            viewBox={`0 0 ${layout.width} ${CANVAS_HEIGHT}`}
            className="h-full w-full select-none"
            role="img"
            aria-label="Interactive project revision graph"
          >
            <defs>
              <marker
                id="futeone-arrow-sage"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#53604a" />
              </marker>
              <marker
                id="futeone-arrow-muted"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#b7b2a8" />
              </marker>
            </defs>

            {layout.extraArcs.map((arc) => {
              const active = hovered?.kind === "comparison" && hovered.id === arc.comparison.id;
              return (
                <g
                  key={`arc-${arc.comparison.id}`}
                  className="cursor-pointer transition-opacity duration-200"
                  style={{ opacity: hovered && !active ? 0.25 : 0.9 }}
                  onMouseEnter={() =>
                    setHovered({
                      kind: "comparison",
                      id: arc.comparison.id,
                      x: arc.midX,
                      y: arc.arcY,
                    })
                  }
                  onClick={() => router.push(`/comparisons/${arc.comparison.id}`)}
                >
                  <path
                    d={arc.path}
                    fill="none"
                    stroke="#87947c"
                    strokeWidth={active ? 2.5 : 1.5}
                    strokeDasharray="6 5"
                  />
                  <rect
                    x={arc.midX - 38}
                    y={arc.arcY - 12}
                    width="76"
                    height="22"
                    rx="11"
                    fill="#ffffff"
                    stroke="#87947c"
                    strokeWidth="1.2"
                  />
                  <text
                    x={arc.midX}
                    y={arc.arcY + 3}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fill="#53604a"
                  >
                    v{arc.comparison.oldVersionNumber}→v{arc.comparison.newVersionNumber}
                  </text>
                </g>
              );
            })}

            {layout.edges.map((edge) => {
              const active = isHighlightedEdge(edge.id, edge.from.version.id, edge.to.version.id);
              const startX = edge.from.x + NODE_RADIUS + 4;
              const endX = edge.to.x - NODE_RADIUS - 6;

              return (
                <g
                  key={edge.id}
                  className="transition-opacity duration-200"
                  style={{ opacity: active ? 1 : 0.22 }}
                >
                  <line
                    x1={startX}
                    y1={edge.from.y}
                    x2={endX}
                    y2={edge.to.y}
                    stroke={edge.comparison ? "#53604a" : "#c5c0b6"}
                    strokeWidth={edge.comparison ? 2.5 : 2}
                    strokeDasharray={edge.comparison ? undefined : "6 6"}
                    markerEnd={
                      edge.comparison ? "url(#futeone-arrow-sage)" : "url(#futeone-arrow-muted)"
                    }
                  />

                  {edge.comparison ? (
                    <g
                      className="cursor-pointer"
                      onMouseEnter={() =>
                        setHovered({
                          kind: "comparison",
                          id: edge.comparison!.id,
                          x: edge.midX,
                          y: edge.midY,
                        })
                      }
                      onClick={() => router.push(`/comparisons/${edge.comparison!.id}`)}
                    >
                      <polygon
                        points={`${edge.midX},${edge.midY - 19} ${edge.midX + 24},${edge.midY} ${edge.midX},${edge.midY + 19} ${edge.midX - 24},${edge.midY}`}
                        fill={
                          hovered?.kind === "comparison" && hovered.id === edge.comparison.id
                            ? "#53604a"
                            : "#ffffff"
                        }
                        stroke="#53604a"
                        strokeWidth="1.8"
                      />
                      <text
                        x={edge.midX}
                        y={edge.midY + 4}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={
                          hovered?.kind === "comparison" && hovered.id === edge.comparison.id
                            ? "#ffffff"
                            : "#343832"
                        }
                      >
                        {edge.comparison.changeCount} Δ
                      </text>
                    </g>
                  ) : null}
                </g>
              );
            })}

            {layout.placedChanges.map((pc) => {
              const colors = statusColors(pc.change.reviewStatus);
              const isInferred = pc.change.impactType === "INFERRED";
              const active = isHighlightedChange(pc);
              const isSelf = hovered?.kind === "change" && hovered.id === pc.change.id;
              const pillW = Math.min(164, Math.max(96, pc.change.field.length * 6.5 + 34));

              return (
                <g
                  key={pc.change.id}
                  className="cursor-pointer transition-opacity duration-200"
                  style={{ opacity: active ? 1 : 0.22 }}
                  onMouseEnter={() =>
                    setHovered({
                      kind: "change",
                      id: pc.change.id,
                      x: pc.x,
                      y: pc.y,
                    })
                  }
                  onClick={() => router.push(`/changes/${pc.change.id}`)}
                >
                  <path
                    d={pc.path}
                    fill="none"
                    stroke={colors.stroke}
                    strokeWidth={isSelf ? 2.4 : 1.5}
                    strokeDasharray={isInferred ? "4 4" : undefined}
                  />
                  <rect
                    x={pc.x - pillW / 2}
                    y={pc.y - 16}
                    width={pillW}
                    height="32"
                    rx="16"
                    fill={colors.fill}
                    stroke={colors.stroke}
                    strokeWidth={isSelf ? 2.2 : 1.3}
                  />
                  <circle cx={pc.x - pillW / 2 + 13} cy={pc.y} r="4" fill={colors.dot} />
                  <text
                    x={pc.x + 2}
                    y={pc.y + 4}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fill={colors.text}
                  >
                    {truncateLabel(pc.change.field, 18)}
                  </text>
                  {pc.change.latestDecision?.comment ? (
                    <g>
                      <circle
                        cx={pc.x + pillW / 2 - 4}
                        cy={pc.y - 12}
                        r="7"
                        fill="#ffffff"
                        stroke={colors.stroke}
                        strokeWidth="1.2"
                      />
                      <circle cx={pc.x + pillW / 2 - 6} cy={pc.y - 12} r="1" fill={colors.stroke} />
                      <circle cx={pc.x + pillW / 2 - 2} cy={pc.y - 12} r="1" fill={colors.stroke} />
                    </g>
                  ) : null}
                </g>
              );
            })}

            {layout.placedVersions.map((pv) => {
              const isSelected = selectedVersionId === pv.version.id;
              const isSelf = hovered?.kind === "version" && hovered.id === pv.version.id;
              const dim = hovered?.kind === "version" && hovered.id !== pv.version.id;

              return (
                <g
                  key={pv.version.id}
                  className="cursor-pointer transition-opacity duration-200"
                  style={{ opacity: dim ? 0.45 : 1 }}
                  onMouseEnter={() =>
                    setHovered({
                      kind: "version",
                      id: pv.version.id,
                      x: pv.x,
                      y: pv.y,
                    })
                  }
                  onClick={() => onSelectVersion(pv.version.id)}
                >
                  {isSelected || pv.isLatest ? (
                    <circle
                      cx={pv.x}
                      cy={pv.y}
                      r={NODE_RADIUS + 8}
                      fill={isSelected ? "#eaeee6" : "transparent"}
                      stroke="#87947c"
                      strokeWidth="1.4"
                      strokeDasharray={isSelected ? undefined : "4 4"}
                    />
                  ) : null}
                  <circle
                    cx={pv.x}
                    cy={pv.y}
                    r={NODE_RADIUS}
                    fill={isSelected ? "#53604a" : "#ffffff"}
                    stroke={isSelected || pv.isLatest || isSelf ? "#53604a" : "#87947c"}
                    strokeWidth={isSelf ? 3 : 2.2}
                  />
                  <text
                    x={pv.x}
                    y={pv.y + 4}
                    textAnchor="middle"
                    fontSize="14"
                    fontWeight="700"
                    fill={isSelected ? "#ffffff" : "#343832"}
                  >
                    v{pv.version.versionNumber}
                  </text>
                  <text
                    x={pv.x}
                    y={pv.y + NODE_RADIUS + 24}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fill="#343832"
                  >
                    {truncateLabel(pv.version.fileName, 20)}
                  </text>
                  <text
                    x={pv.x}
                    y={pv.y + NODE_RADIUS + 39}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#5f6159"
                  >
                    {formatFileTypeLabel(pv.version.mimeType)} · {formatBytes(pv.version.sizeBytes)}
                  </text>
                </g>
              );
            })}
          </svg>

          {hovered ? (
            <div
              key={`${hovered.kind}-${hovered.id}`}
              className={cn(
                "animate-futeone-popover pointer-events-auto absolute z-30 w-80 max-w-[calc(100%-2rem)] rounded-xl border border-border bg-surface p-3.5 shadow-lg",
                popoverTop ? "bottom-4" : "top-4",
              )}
              style={{ left: `${popoverLeftPct}%` }}
            >
              {hoveredChangeObj ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-sm font-semibold text-text-primary">
                      {hoveredChangeObj.change.field}
                    </span>
                    <Badge
                      variant={
                        hoveredChangeObj.change.reviewStatus === "APPROVED"
                          ? "approved"
                          : hoveredChangeObj.change.reviewStatus === "REJECTED"
                            ? "error"
                            : "pending"
                      }
                    >
                      {hoveredChangeObj.change.reviewStatus === "APPROVED" ? (
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      ) : hoveredChangeObj.change.reviewStatus === "REJECTED" ? (
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3 w-3" aria-hidden="true" />
                      )}
                      {hoveredChangeObj.change.reviewStatus}
                    </Badge>
                  </div>

                  <div className="rounded-md border border-border bg-canvas px-2.5 py-1.5 text-xs">
                    <span className="text-text-secondary">
                      {hoveredChangeObj.change.oldValue || "Not present"}
                    </span>
                    <span className="mx-1.5 text-text-secondary">→</span>
                    <span className="font-medium text-text-primary">
                      {hoveredChangeObj.change.newValue || "Removed"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={
                        hoveredChangeObj.change.impactType === "INFERRED" ? "inferred" : "neutral"
                      }
                    >
                      {hoveredChangeObj.change.impactType === "INFERRED" ? (
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                      ) : null}
                      {hoveredChangeObj.change.impactType === "INFERRED" ? "Inferred" : "Explicit"}
                    </Badge>
                    {hoveredChangeObj.change.affectedDepartments.map((dept) => (
                      <Badge key={dept} variant="neutral">
                        {dept}
                      </Badge>
                    ))}
                  </div>

                  {hoveredChangeObj.change.latestDecision?.comment ? (
                    <div
                      className={cn(
                        "flex items-start gap-1.5 rounded-md border px-2.5 py-1.5 text-xs",
                        hoveredChangeObj.change.reviewStatus === "REJECTED"
                          ? "border-error/30 bg-error-soft text-error"
                          : "border-sage/40 bg-sage-soft/70 text-sage-strong",
                      )}
                    >
                      <MessageSquareText
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>{hoveredChangeObj.change.latestDecision.reviewerName}:</strong>{" "}
                        {hoveredChangeObj.change.latestDecision.comment}
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs text-text-secondary">
                      {hoveredChangeObj.change.suggestedAction}
                    </p>
                  )}

                  <p className="text-[11px] font-medium text-sage-strong">
                    Click node to view full history →
                  </p>
                </div>
              ) : hoveredVersionObj ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-text-primary">
                      Version {hoveredVersionObj.version.versionNumber}
                    </span>
                    <Badge variant={hoveredVersionObj.isLatest ? "approved" : "neutral"}>
                      {formatFileTypeLabel(hoveredVersionObj.version.mimeType)}
                    </Badge>
                  </div>
                  <p className="truncate text-xs font-medium text-text-primary">
                    {hoveredVersionObj.version.fileName}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {formatBytes(hoveredVersionObj.version.sizeBytes)} ·{" "}
                    {hoveredVersionObj.version.uploadedBy.displayName} ·{" "}
                    {new Date(hoveredVersionObj.version.createdAt).toLocaleString()}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-sage-strong">Click node to preview</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      disabled={downloadingId === hoveredVersionObj.version.id}
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleDownload(hoveredVersionObj.version);
                      }}
                    >
                      {downloadingId === hoveredVersionObj.version.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-3 w-3" aria-hidden="true" />
                      )}
                      Download
                    </Button>
                  </div>
                </div>
              ) : hoveredComparisonObj ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-text-primary">
                      v{hoveredComparisonObj.oldVersionNumber} → v
                      {hoveredComparisonObj.newVersionNumber}
                    </span>
                    <Badge
                      variant={
                        hoveredComparisonObj.status === "COMPLETED"
                          ? "approved"
                          : hoveredComparisonObj.status === "FAILED"
                            ? "error"
                            : "pending"
                      }
                    >
                      {hoveredComparisonObj.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-text-secondary">
                    {hoveredComparisonObj.summary ??
                      `${hoveredComparisonObj.changeCount} traced changes`}
                  </p>
                  <p className="text-[11px] font-medium text-sage-strong">
                    Click diamond to open line diff →
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <p className="text-xs text-text-secondary">
        Hover any circle (version), diamond (comparison), or branch pill (change) to inspect deltas
        and reviewer comments. Click to open full details.
      </p>
    </div>
  );
}
