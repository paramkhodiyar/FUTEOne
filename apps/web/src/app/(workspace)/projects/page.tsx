"use client";

import type { ProjectSummary } from "@futeone/contracts";
import { ArrowRight, FolderKanban, GitBranch, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ProjectIcon } from "@/components/projects/project-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { useAuth } from "@/features/auth/auth-provider";
import { apiRequestWithMeta } from "@/lib/api-client";

const PAGE_SIZE = 9;

export default function ProjectsPage() {
  const { session } = useAuth();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String((page - 1) * PAGE_SIZE),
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
  }, [page, debouncedSearch]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={session?.organisation.name ?? "Workspace"}
        title="Projects"
        description="Browse project briefs, document versions, and revision history."
        actions={
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search projects..."
            ariaLabel="Search projects"
            className="w-full sm:w-64"
          />
        }
      />

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : error ? (
        <ErrorState
          title="Unable to load projects"
          description={error}
          action={
            <Button size="md" onClick={() => void loadProjects()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          }
        />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={debouncedSearch ? "No matching projects" : "No projects yet"}
          description={
            debouncedSearch
              ? `No projects match "${debouncedSearch}". Try a different search term.`
              : "Projects added for your organisation will appear here."
          }
          action={
            debouncedSearch ? (
              <Button variant="outline" size="sm" onClick={() => setSearch("")}>
                Clear search
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-label="Project list">
            {projects.map((project) => (
              <Card key={project.id} className="flex flex-col transition-colors hover:border-sage">
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <ProjectIcon slug={project.slug} size="md" />
                      <CardTitle className="truncate">{project.name}</CardTitle>
                    </div>
                    <Badge variant={project.latestVersionNumber > 0 ? "approved" : "neutral"}>
                      {project.latestVersionNumber > 0
                        ? `v${project.latestVersionNumber}`
                        : "No uploads"}
                    </Badge>
                  </div>
                  <CardDescription className="pt-1">
                    {project.description ?? "Project brief revision tracking."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1 text-xs text-text-secondary">
                  {project.versionCount} {project.versionCount === 1 ? "version" : "versions"}{" "}
                  stored
                </CardContent>
                <CardFooter className="flex-wrap gap-2 border-t border-border pt-3">
                  <span className="text-xs text-text-secondary">
                    Updated {new Date(project.updatedAt).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button asChild size="sm" variant="ghost" className="h-8 px-2 text-xs">
                      <Link href={`/versions?projectId=${project.id}`}>
                        <GitBranch className="h-3.5 w-3.5 text-sage-strong" aria-hidden="true" />
                        Graph
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline" className="h-8">
                      <Link href={`/projects/${project.id}`}>
                        Open
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            ))}
          </section>

          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            totalItems={totalCount}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
