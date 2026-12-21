"use client";

import type { NotificationRecord } from "@futeone/contracts";
import { ArrowRight, Bell, CheckCheck, CircleDot, Clock, RotateCcw, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/api-client";
import { cn } from "@/lib/utils";

export interface NotificationBellProps {
  unreadCount: number;
  onUpdated: () => void;
}

export function NotificationBell({ unreadCount, onUpdated }: NotificationBellProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const loadRecent = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<NotificationRecord[]>("/notifications?limit=5");
      setItems(data);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    void loadRecent();

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, loadRecent]);

  async function handleSelect(item: NotificationRecord) {
    setOpen(false);
    if (!item.readAt) {
      try {
        await apiRequest(`/notifications/${item.id}/read`, {
          method: "PATCH",
          body: { read: true },
        });
        onUpdated();
      } catch {
        // Navigate even if read-state update transiently fails.
      }
    }
    router.push(`/changes/${item.changeId}`);
  }

  async function handleMarkAllRead() {
    setMarkingAll(true);
    try {
      await apiRequest("/notifications/mark-all-read", { method: "POST" });
      const now = new Date().toISOString();
      setItems((prev) => prev.map((entry) => ({ ...entry, readAt: entry.readAt ?? now })));
      onUpdated();
      toast.success("All notifications marked as read.");
    } catch {
      toast.error("Could not mark notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-transparent text-text-secondary transition-colors hover:bg-surface-subtle hover:text-text-primary",
          open && "border-border bg-surface-subtle text-text-primary",
        )}
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-clay-strong px-1 text-[10px] font-semibold leading-none text-white"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Recent notifications"
          className="animate-futeone-popover fixed right-3 top-14 z-40 w-[calc(100vw-1.5rem)] max-w-sm overflow-hidden rounded-lg border border-border bg-surface shadow-lg sm:absolute sm:right-0 sm:top-11 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-text-primary">Notifications</p>
              {unreadCount > 0 ? <Badge variant="pending">{unreadCount} new</Badge> : null}
            </div>
            {unreadCount > 0 ? (
              <button
                type="button"
                disabled={markingAll}
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 text-xs font-medium text-sage-strong hover:underline disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Mark all read
              </button>
            ) : null}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {loading ? (
              <div className="flex flex-col gap-2 p-4">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell className="mx-auto mb-2 h-5 w-5 text-text-secondary/60" aria-hidden="true" />
                <p className="text-sm font-medium text-text-primary">All caught up</p>
                <p className="mt-0.5 text-xs text-text-secondary">
                  Approvals and review feedback will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {items.map((item) => {
                  const isUnread = !item.readAt;
                  const isRejected = item.type === "CHANGE_REJECTED";
                  const isReapproval = item.type === "REAPPROVAL_REQUESTED";
                  const isPendingReview = item.type === "CHANGE_PENDING_REVIEW";
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => void handleSelect(item)}
                        className={cn(
                          "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-subtle/70",
                          isUnread &&
                            (isRejected
                              ? "bg-error-soft/35"
                              : isReapproval
                                ? "bg-clay-soft/40"
                                : isPendingReview
                                  ? "bg-sage-soft/35"
                                  : "bg-clay-soft/25"),
                        )}
                      >
                        <span className="mt-0.5 shrink-0">
                          {isRejected ? (
                            <XCircle className="h-4 w-4 text-error" aria-hidden="true" />
                          ) : isReapproval ? (
                            <RotateCcw className="h-4 w-4 text-clay-strong" aria-hidden="true" />
                          ) : isPendingReview ? (
                            <Clock className="h-4 w-4 text-sage-strong" aria-hidden="true" />
                          ) : isUnread ? (
                            <CircleDot className="h-4 w-4 text-clay-strong" aria-hidden="true" />
                          ) : (
                            <Bell className="h-4 w-4 text-text-secondary/50" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-text-primary">
                            {item.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-text-secondary">
                            {item.body}
                          </p>
                          <p className="mt-1 text-[11px] text-text-secondary/80">
                            {new Date(item.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-border bg-canvas/60 px-4 py-2.5">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="w-full justify-between text-xs"
              onClick={() => setOpen(false)}
            >
              <Link href="/notifications">
                <span>Show all notifications</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
