"use client";

import type { ProjectSummary } from "@briefline/contracts";
import { ArrowRight, FolderKanban } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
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
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { useAuth } from "@/features/auth/auth-provider";
import { apiRequest } from "@/lib/api-client";

export default function ProjectsPage() {
  const { session } = useAuth();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ProjectSummary[]>("/projects");
      setProjects(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load projects.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={session?.organisation.name ?? "Workspace"}
        title="Projects"
        description="View project briefs, immutable document version history, and revisions for your organisation."
      />

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : error ? (
        <ErrorState
          title="Unable to load projects"
          description={error}
          action={
            <Button variant="secondary" size="sm" onClick={() => void loadProjects()}>
              Retry
            </Button>
          }
        />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Projects seeded or added for your organisation will appear here."
        />
      ) : (
        <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-label="Project list">
          {projects.map((project) => (
            <Card key={project.id} className="flex flex-col">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle>{project.name}</CardTitle>
                  <Badge variant={project.latestVersionNumber > 0 ? "approved" : "neutral"}>
                    {project.latestVersionNumber > 0
                      ? `v${project.latestVersionNumber}`
                      : "No uploads"}
                  </Badge>
                </div>
                <CardDescription>
                  {project.description ?? "Project brief revision tracking."}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1 text-xs text-text-secondary">
                {project.versionCount} {project.versionCount === 1 ? "version" : "versions"} stored
              </CardContent>
              <CardFooter className="border-t border-border pt-3">
                <span className="text-xs text-text-secondary">
                  Updated {new Date(project.updatedAt).toLocaleDateString()}
                </span>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/projects/${project.id}`}>
                    Open
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
