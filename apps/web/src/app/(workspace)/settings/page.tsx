"use client";

import type { OrganisationSummary } from "@futeone/contracts";
import { CheckCircle2, Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/features/auth/auth-provider";
import { ApiClientError, apiRequest } from "@/lib/api-client";

export default function SettingsPage() {
  const { session, can, setSession } = useAuth();
  const canManageOrg = can("change:approve");

  const [orgName, setOrgName] = useState(session?.organisation.name ?? "");
  const [tagline, setTagline] = useState(session?.organisation.settings.tagline ?? "");
  const [requireComment, setRequireComment] = useState(
    session?.organisation.settings.requireDecisionComment === true,
  );
  const [saving, setSaving] = useState(false);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;

    setSaving(true);
    try {
      const updated = await apiRequest<OrganisationSummary>("/organisation/settings", {
        method: "PATCH",
        body: {
          name: orgName.trim(),
          tagline: tagline.trim(),
          requireDecisionComment: requireComment,
        },
      });
      setSession({ ...session, organisation: updated });
      toast.success("Organisation preferences saved.");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Manage your account details and organisation preferences."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Your profile</CardTitle>
            <CardDescription>Signed-in workspace account.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div>
              <p className="text-xs text-text-secondary">Name</p>
              <p className="font-medium text-text-primary">{session?.user.displayName ?? "—"}</p>
            </div>
            <div>
              <p className="text-xs text-text-secondary">Email</p>
              <p className="font-medium text-text-primary">{session?.user.email ?? "—"}</p>
            </div>
            <div>
              <p className="text-xs text-text-secondary">Role</p>
              <div className="mt-1">
                <Badge variant="neutral">{session?.user.role ?? "—"}</Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Organisation</CardTitle>
              <Badge variant="approved">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Active
              </Badge>
            </div>
            <CardDescription>
              {canManageOrg
                ? "Update workspace branding and approval preferences."
                : "Managed by your organisation's Reviewer."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="org-name">Organisation name</Label>
                <Input
                  id="org-name"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  disabled={!canManageOrg || saving}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="org-tagline">Portfolio tagline</Label>
                <Input
                  id="org-tagline"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Short description of your projects"
                  disabled={!canManageOrg || saving}
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-canvas px-3 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-text-primary">
                    Require approval comments
                  </p>
                  <p className="text-xs text-text-secondary">
                    Ask Reviewers for a short note when approving a change.
                  </p>
                </div>
                <Switch
                  checked={requireComment}
                  onCheckedChange={setRequireComment}
                  disabled={!canManageOrg || saving}
                  aria-label="Require approval comments"
                />
              </div>

              {canManageOrg ? (
                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={saving || orgName.trim().length < 2}>
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    {saving ? "Saving..." : "Save changes"}
                  </Button>
                </div>
              ) : null}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
