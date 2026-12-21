"use client";

import type { ProjectSummary } from "@futeone/contracts";
import { Building2, Check, ChevronDown, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequestWithMeta } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { ProjectIcon } from "./project-icon";

const PICKER_PAGE_SIZE = 6;

export interface ProjectPickerProps {
  value: string;
  selectedLabel?: string;
  onChange: (projectId: string, project: ProjectSummary | null) => void;
  allowAll?: boolean;
  allLabel?: string;
  placeholder?: string;
  title?: string;
  description?: string;
  className?: string;
}

export function ProjectPicker({
  value,
  selectedLabel,
  onChange,
  allowAll = true,
  allLabel = "All projects",
  placeholder = "Select project",
  title = "Select a project",
  description = "Search and browse your organisation's projects.",
  className,
}: ProjectPickerProps) {
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolvedName, setResolvedName] = useState<string>(selectedLabel ?? "");

  useEffect(() => {
    if (selectedLabel !== undefined) {
      setResolvedName(selectedLabel);
    }
  }, [selectedLabel]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadProjects = useCallback(async () => {
    if (!open) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        limit: String(PICKER_PAGE_SIZE),
        offset: String((page - 1) * PICKER_PAGE_SIZE),
      });
      if (debouncedSearch) {
        qs.set("q", debouncedSearch);
      }
      const result = await apiRequestWithMeta<ProjectSummary[]>(`/projects?${qs.toString()}`);
      setProjects(result.data);
      setTotalCount(result.totalCount ?? result.data.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load projects.");
    } finally {
      setLoading(false);
    }
  }, [open, page, debouncedSearch]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  function handleSelect(project: ProjectSummary | null) {
    if (project) {
      setResolvedName(project.name);
      onChange(project.id, project);
    } else {
      setResolvedName("");
      onChange("", null);
    }
    setOpen(false);
  }

  const displayLabel = value
    ? resolvedName || "Selected project"
    : allowAll
      ? allLabel
      : placeholder;

  return (
    <>
      <div className={cn("inline-flex items-center", className)}>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            "h-9 min-w-[10.5rem] max-w-[16rem] justify-between gap-2 bg-surface px-3 font-normal text-text-primary",
            value && "border-sage/70 bg-sage-soft/35",
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            <Building2
              className={cn("h-4 w-4 shrink-0", value ? "text-sage-strong" : "text-text-secondary")}
              aria-hidden="true"
            />
            <span className="truncate">{displayLabel}</span>
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-text-secondary" aria-hidden="true" />
        </Button>

        {allowAll && value ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => handleSelect(null)}
            aria-label="Clear project filter"
            className="ml-1 h-8 w-8 p-0 text-text-secondary hover:text-text-primary"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            setSearch("");
            setDebouncedSearch("");
            setPage(1);
          }
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader className="mb-3">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search projects by name or description..."
            ariaLabel="Search projects"
            className="mb-3 w-full"
          />

          <div className="flex max-h-[22rem] flex-col gap-2 overflow-y-auto pr-0.5">
            {allowAll && !debouncedSearch && page === 1 ? (
              <button
                type="button"
                onClick={() => handleSelect(null)}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors",
                  !value
                    ? "border-sage-strong bg-sage-soft/60"
                    : "border-border bg-surface hover:border-sage/70 hover:bg-canvas",
                )}
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface-subtle text-text-secondary">
                    <Building2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-text-primary">{allLabel}</p>
                    <p className="text-xs text-text-secondary">Show records across every project</p>
                  </div>
                </div>
                {!value ? (
                  <Check className="h-4 w-4 shrink-0 text-sage-strong" aria-hidden="true" />
                ) : null}
              </button>
            ) : null}

            {loading ? (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : error ? (
              <div className="flex flex-col items-center gap-2 rounded-lg border border-error/40 bg-error-soft px-4 py-6 text-center">
                <p className="text-xs text-error">{error}</p>
                <Button size="sm" variant="outline" onClick={() => void loadProjects()}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Try again
                </Button>
              </div>
            ) : projects.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-canvas px-4 py-8 text-center">
                <p className="text-sm font-medium text-text-primary">No matching projects</p>
                <p className="mt-1 text-xs text-text-secondary">
                  {debouncedSearch
                    ? `No projects match "${debouncedSearch}".`
                    : "No projects are available in your organisation yet."}
                </p>
              </div>
            ) : (
              projects.map((project) => {
                const isSelected = value === project.id;
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => handleSelect(project)}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-all",
                      isSelected
                        ? "border-sage-strong bg-sage-soft/60"
                        : "border-border bg-surface hover:border-sage/70 hover:bg-canvas",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <ProjectIcon slug={project.slug} size="sm" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-semibold text-text-primary">
                            {project.name}
                          </span>
                          <span className="rounded-sm bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-text-secondary">
                            {project.versionCount} {project.versionCount === 1 ? "ver" : "vers"}
                          </span>
                        </div>
                        {project.description ? (
                          <p className="truncate text-xs text-text-secondary">
                            {project.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {isSelected ? (
                      <Check className="h-4 w-4 shrink-0 text-sage-strong" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })
            )}
          </div>

          {totalCount > PICKER_PAGE_SIZE ? (
            <div className="mt-3 border-t border-border pt-3">
              <Pagination
                page={page}
                pageSize={PICKER_PAGE_SIZE}
                totalItems={totalCount}
                onPageChange={setPage}
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
