"use client";

import type { HealthStatus } from "@briefline/contracts";
import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/state-feedback";
import { apiRequest } from "@/lib/api-client";

export default function OverviewPage() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkHealth = useCallback(async (showToast = false) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<HealthStatus>("/health");
      setHealth(data);
      if (showToast) {
        toast.success("API and database connection verified.");
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not reach the Briefline API service.";
      setError(message);
      setHealth(null);
      if (showToast) {
        toast.error(message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth(false);
  }, [checkHealth]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Phase 0 · Foundation"
        title="Overview"
        description="Core monorepo, Express API, PostgreSQL connectivity, and reusable UI shell."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void checkHealth(true)}
            disabled={loading}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Check connection
          </Button>
        }
      />

      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-label="Foundation status">
        <Card>
          <CardHeader>
            <CardTitle>API Service</CardTitle>
            <CardDescription>Express `/api/v1` via same-origin Next.js proxy</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-6 w-28" />
            ) : error ? (
              <Badge variant="error">
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Unreachable
              </Badge>
            ) : (
              <Badge variant="approved">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {health?.status === "ok" ? "Healthy" : "Degraded"}
              </Badge>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>PostgreSQL</CardTitle>
            <CardDescription>Direct `pg` pool with SQL migrations</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-6 w-28" />
            ) : health?.database === "connected" ? (
              <Badge variant="approved">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Connected
              </Badge>
            ) : (
              <Badge variant="error">
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Disconnected
              </Badge>
            )}
          </CardContent>
        </Card>

        <Card className="md:col-span-2 lg:col-span-1">
          <CardHeader>
            <CardTitle>Next Phase</CardTitle>
            <CardDescription>Identity, RBAC, and tenant isolation</CardDescription>
          </CardHeader>
          <CardContent>
            <Badge variant="pending">Phase 1 queued</Badge>
          </CardContent>
        </Card>
      </section>

      {error ? (
        <ErrorState
          title="API health check failed"
          description={error}
          action={
            <Button variant="secondary" size="sm" onClick={() => void checkHealth(true)}>
              Retry
            </Button>
          }
        />
      ) : null}
    </div>
  );
}
