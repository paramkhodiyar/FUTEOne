"use client";

import type { NotificationRecord } from "@futeone/contracts";
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CircleDot,
  Clock,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ALERTS_UPDATED_EVENT } from "@/app/(workspace)/layout";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/state-feedback";
import { apiRequest, apiRequestWithMeta } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadNotifications = useCallback(async () => {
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

      const result = await apiRequestWithMeta<NotificationRecord[]>(
        `/notifications?${qs.toString()}`,
      );
      setItems(result.data);
      setTotalCount(result.totalCount ?? result.data.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your alerts.");
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function toggleRead(item: NotificationRecord) {
    setBusyId(item.id);
    const nextRead = !item.readAt;
    try {
      const updated = await apiRequest<NotificationRecord>(`/notifications/${item.id}/read`, {
        method: "PATCH",
        body: { read: nextRead },
      });
      setItems((prev) => prev.map((entry) => (entry.id === updated.id ? updated : entry)));
      window.dispatchEvent(new Event(ALERTS_UPDATED_EVENT));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update alert status.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    setMarkingAll(true);
    try {
      await apiRequest("/notifications/mark-all-read", { method: "POST" });
      const now = new Date().toISOString();
      setItems((prev) => prev.map((entry) => ({ ...entry, readAt: entry.readAt ?? now })));
      window.dispatchEvent(new Event(ALERTS_UPDATED_EVENT));
      toast.success("All alerts marked as read.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark all alerts read.");
    } finally {
      setMarkingAll(false);
    }
  }

  const unreadCount = items.filter((item) => !item.readAt).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Inbox"
        title="Alerts"
        description="Updates sent when brief changes are approved or returned with feedback."
        actions={
          <>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search alerts..."
              ariaLabel="Search alerts"
              className="w-full sm:w-56"
            />
            <Badge variant={unreadCount > 0 ? "pending" : "neutral"}>{unreadCount} unread</Badge>
            {unreadCount > 0 ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleMarkAllRead()}
                disabled={markingAll}
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {markingAll ? "Updating..." : "Mark all read"}
              </Button>
            ) : null}
          </>
        }
      />

      {loading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : error ? (
        <ErrorState
          title="Unable to load alerts"
          description={error}
          action={
            <Button size="md" onClick={() => void loadNotifications()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={debouncedSearch ? "No matching alerts" : "No alerts yet"}
          description={
            debouncedSearch
              ? `No alerts match "${debouncedSearch}".`
              : "Whenever a Reviewer approves a change for your team or rejects one with feedback, you'll see it here."
          }
          action={
            debouncedSearch ? (
              <Button variant="outline" size="sm" onClick={() => setSearch("")}>
                Clear search
              </Button>
            ) : (
              <Button asChild variant="outline" size="sm">
                <Link href="/changes">View changes</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3">
            {items.map((item) => {
              const isUnread = !item.readAt;
              const isRejected = item.type === "CHANGE_REJECTED";
              const isReapproval = item.type === "REAPPROVAL_REQUESTED";
              const isPendingReview = item.type === "CHANGE_PENDING_REVIEW";
              return (
                <Card
                  key={item.id}
                  className={cn(
                    "transition-colors",
                    isRejected && isUnread
                      ? "border-error/45 bg-error-soft/35"
                      : isReapproval && isUnread
                        ? "border-clay/60 bg-clay-soft/30"
                        : isPendingReview && isUnread
                          ? "border-sage/55 bg-sage-soft/30"
                          : isUnread
                            ? "border-clay/60 bg-clay-soft/20"
                            : undefined,
                  )}
                >
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-1 shrink-0">
                        {isRejected ? (
                          <XCircle className="h-4 w-4 text-error" aria-label="Rejected" />
                        ) : isReapproval ? (
                          <RotateCcw className="h-4 w-4 text-clay-strong" aria-label="Reapproval" />
                        ) : isPendingReview ? (
                          <Clock className="h-4 w-4 text-sage-strong" aria-label="Pending review" />
                        ) : isUnread ? (
                          <CircleDot className="h-4 w-4 text-clay-strong" aria-label="Unread" />
                        ) : (
                          <Bell className="h-4 w-4 text-text-secondary/60" aria-label="Read" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-text-primary">{item.title}</p>
                          <Badge
                            variant={
                              isRejected
                                ? "error"
                                : isReapproval
                                  ? "pending"
                                  : isPendingReview
                                    ? "neutral"
                                    : "approved"
                            }
                          >
                            {isRejected
                              ? "Feedback"
                              : isReapproval
                                ? "Reapproval"
                                : isPendingReview
                                  ? "Needs review"
                                  : "Approved"}
                          </Badge>
                          {isUnread ? <Badge variant="pending">New</Badge> : null}
                        </div>
                        <p className="mt-1 text-sm text-text-secondary">{item.body}</p>
                        <p className="mt-1 text-xs text-text-secondary">
                          {new Date(item.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busyId === item.id}
                        onClick={() => void toggleRead(item)}
                      >
                        {isUnread ? "Mark read" : "Mark unread"}
                      </Button>
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/changes/${item.changeId}`}>
                          View change
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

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
