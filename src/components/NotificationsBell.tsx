"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Check, Ban } from "lucide-react";
import { useLiveSync } from "@/lib/hooks/useLiveSync";
import type { NotificationRecord } from "@/lib/types";
import { formatRelativeTime } from "@/lib/format";

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          notifications: NotificationRecord[];
          unreadCount: number;
        };
        setItems(data.notifications);
        setUnread(data.unreadCount);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Live two-way notification counter sync across devices & accounts
  useLiveSync(["notifications"], () => {
    void load();
  });

  useEffect(() => {
    let active = true;
    fetch("/api/notifications", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: { notifications: NotificationRecord[]; unreadCount: number } | null
        ) => {
          if (active && data) {
            setItems(data.notifications);
            setUnread(data.unreadCount);
          }
        }
      )
      .catch(() => {
        // Non-fatal on mount
      });
    return () => {
      active = false;
    };
  }, []);

  async function markRead(id: string) {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationId: id }),
    });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnread((c) => Math.max(0, c - 1));
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) load();
        }}
        aria-expanded={open}
        aria-label={`Notifications (${unread} unread)`}
        className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#D0C9BE] bg-white text-[#19283E] hover:bg-[#F7F5F2]"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#BE2142] px-1 text-[11px] font-bold text-white">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="In-app notification history"
          className="absolute right-0 z-50 mt-2 w-[340px] max-w-[90vw] rounded-2xl border border-[#E5E0D8] bg-white p-3 shadow-lg"
        >
          <div className="flex items-center justify-between px-2 pb-2 border-b border-[#F0EDE8]">
            <h2 className="text-[14px] font-semibold text-[#19283E]">
              In-app notifications
            </h2>
            <span className="text-[12px] text-[#526074]">
              {unread} unread
            </span>
          </div>

          <div className="mt-2 max-h-[320px] space-y-2 overflow-y-auto">
            {loading && items.length === 0 ? (
              <p className="p-3 text-[13px] text-[#526074]">Loading...</p>
            ) : items.length === 0 ? (
              <p className="p-3 text-[13px] text-[#526074]">
                No notifications yet. Push notifications are optional — in-app
                history always appears here.
              </p>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3 text-[13px] ${
                    n.stopped
                      ? "border-[#E5E0D8] bg-[#F7F5F2] opacity-75"
                      : n.read
                        ? "border-[#F0EDE8] bg-white"
                        : "border-[#F2C7D0] bg-[#FCF6F5]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-[#19283E]">{n.title}</p>
                    {!n.read && !n.stopped && (
                      <button
                        type="button"
                        onClick={() => markRead(n.id)}
                        title="Mark read"
                        className="rounded p-1 text-[#526074] hover:bg-white hover:text-[#19283E]"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-[#526074]">{n.body}</p>
                  <div className="mt-2 flex items-center justify-between text-[12px] text-[#526074]">
                    <span>{formatRelativeTime(n.createdAt)}</span>
                    {n.stopped ? (
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Ban className="h-3 w-3" aria-hidden="true" /> Alerts stopped
                      </span>
                    ) : (
                      n.link && (
                        <Link
                          href={n.link}
                          onClick={() => setOpen(false)}
                          className="font-semibold text-[#BE2142] hover:underline"
                        >
                          Open
                        </Link>
                      )
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
