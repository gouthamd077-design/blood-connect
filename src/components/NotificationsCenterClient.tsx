"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { formatRelativeTime } from "@/lib/format";
import type { NotificationRecord } from "@/lib/types";

export function NotificationsCenterClient({
  initialItems,
}: {
  initialItems: NotificationRecord[];
}) {
  const [items, setItems] = useState(initialItems);
  const [busy, setBusy] = useState(false);

  async function markRead(id: string) {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }

  async function markAllRead() {
    setBusy(true);
    try {
      for (const n of items.filter((x) => !x.read)) {
        await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: n.id }),
        });
      }
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    } finally {
      setBusy(false);
    }
  }

  const unreadCount = items.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold tracking-[-0.02em] text-[#0F172A] md:text-[34px]">
            Notifications
          </h1>
          <p className="mt-1 text-[14px] text-[#64748B]">
            {unreadCount} unread alert{unreadCount === 1 ? "" : "s"} · Private
            details stay hidden inside notification previews.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={markAllRead}
            className="bc-btn-neutral !min-h-[42px] !text-[13px]"
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            Mark all as read
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="bc-card bg-white p-10 text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626]">
            <Bell className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-3 text-[16px] font-bold text-[#0F172A]">
            No notifications yet
          </p>
          <p className="mt-1 text-[14px] text-[#64748B]">
            Hospital approvals, donor responses, weekly availability reminders,
            and donation updates will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <article
              key={n.id}
              className={`rounded-2xl border p-4 transition-colors ${
                n.read
                  ? "border-[#E2E8F0] bg-white"
                  : "border-[#FECACA] bg-[#FEF2F2]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {!n.read && (
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#DC2626]" />
                    )}
                    <h2 className="text-[15px] font-bold text-[#0F172A]">
                      {n.title}
                    </h2>
                  </div>
                  <p className="mt-1 text-[13px] text-[#475569]">{n.body}</p>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    {formatRelativeTime(n.createdAt)} · {n.type.replace(/_/g, " ")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {n.link && (
                    <Link
                      href={n.link}
                      onClick={() => {
                        if (!n.read) void markRead(n.id);
                      }}
                      className="bc-btn-secondary !min-h-[36px] !px-3 !text-[12px]"
                    >
                      Open
                    </Link>
                  )}
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id)}
                      className="bc-btn-neutral !min-h-[36px] !px-3 !text-[12px]"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
