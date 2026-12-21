"use client";

import type { AiStatus, HealthStatus } from "@futeone/contracts";
import { CheckCircle2, FolderKanban, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/state-feedback";
import { useAuth } from "@/features/auth/auth-provider";
import { apiRequest } from "@/lib/api-client";

export default function OverviewPage() {
  const { session } = useAuth();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkStatus = useCallback(async (showToast = false) => {
    setLoading(true);
    setError(null);
    try {
      const [healthData, aiData] = await Promise.all([
        apiRequest<HealthStatus>("/health"),
        apiRequest<AiStatus>("/ai/status"),
      ]);
      setHealth(healthData);
      setAiStatus(aiData);
      if (showToast) {
        toast.success("Service and AI configuration checked.");
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not reach the FuteOne API service.";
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
    void checkStatus(false);
  }, [checkStatus]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={session?.organisation.name ?? "Workspace"}
        title="Overview"
        description={
          session
            ? `Signed in as ${session.user.displayName} (${session.user.role.toLowerCase()}).`
            : "Your FuteOne workspace."
        }
        actions={
          <>
            <Button asChild size="sm">
              <Link href="/projects">
                <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                Open projects
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void checkStatus(true)}
              disabled={loading}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Check status
            </Button>
          </>
        }
      />

      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-label="Workspace status">
        <Card>
          <CardHeader>
            <CardTitle>Organisation</CardTitle>
            <CardDescription>Server-verified tenant boundary</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <p className="text-sm font-medium text-text-primary">
              {session?.organisation.name ?? "—"}
            </p>
            <div>
              <Badge variant="approved">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Tenant isolated
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>API &amp; Database</CardTitle>
            <CardDescription>
              Express <code className="font-mono text-xs">/api/v1</code> + PostgreSQL
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-6 w-28" />
            ) : health?.status === "ok" && health.database === "connected" ? (
              <Badge variant="approved">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Healthy
              </Badge>
            ) : (
              <Badge variant="error">
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Unavailable
              </Badge>
            )}
          </CardContent>
        </Card>

        <Card className="md:col-span-2 lg:col-span-1">
          <CardHeader>
            <CardTitle>AI Analyzer</CardTitle>
            <CardDescription>
              {aiStatus?.configured
                ? `${aiStatus.provider}:${aiStatus.model}`
                : "Manual verification fallback ready"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-6 w-28" />
            ) : aiStatus?.configured ? (
              <Badge variant="approved">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Configured ({aiStatus.provider})
              </Badge>
            ) : (
              <Badge variant="pending">Manual mode active</Badge>
            )}
          </CardContent>
        </Card>
      </section>

      {session ? (
        <Card>
          <CardHeader>
            <CardTitle>Granted permissions</CardTitle>
            <CardDescription>Enforced on the server for your role.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {session.permissions.map((permission) => (
              <Badge key={permission} variant="neutral">
                {permission}
              </Badge>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {error ? (
        <ErrorState
          title="Health check failed"
          description={error}
          action={
            <Button variant="secondary" size="sm" onClick={() => void checkStatus(true)}>
              Retry
            </Button>
          }
        />
      ) : null}
    </div>
  );
}
