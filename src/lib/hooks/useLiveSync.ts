"use client";

import { useEffect, useRef } from "react";

export type LiveSyncTopic =
  | "donors"
  | "requests"
  | "stock"
  | "notifications"
  | "responses";

interface VersionPayload {
  ok?: boolean;
  versions?: Record<LiveSyncTopic, string>;
}

/**
 * Visibility-aware real-time sync hook backed by `/api/realtime/version`.
 * Checks the shared persistent DB fingerprint every `intervalMs` (default 3.5s)
 * and calls `onChange` ONLY when a subscribed topic actually changed — giving
 * near-instant two-way updates across accounts, devices, and browsers without
 * requiring manual refreshes or weakening RLS.
 */
export function useLiveSync(
  topics: readonly LiveSyncTopic[],
  onChange: () => void,
  options?: { intervalMs?: number; enabled?: boolean }
) {
  const intervalMs = options?.intervalMs ?? 3500;
  const enabled = options?.enabled ?? true;
  const onChangeRef = useRef(onChange);
  const topicsKey = topics.join(",");
  const prevRef = useRef<Record<string, string> | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const topicList = topicsKey.split(",").filter(Boolean) as LiveSyncTopic[];

    const check = async () => {
      if (!active || document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/realtime/version", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as VersionPayload;
        const next = data.versions;
        if (!next || !active) return;

        if (prevRef.current === null) {
          prevRef.current = next;
          return;
        }

        const changed = topicList.some((t) => prevRef.current![t] !== next[t]);
        prevRef.current = next;
        if (changed) {
          onChangeRef.current();
        }
      } catch {
        // Transient network hiccup — next heartbeat retries automatically
      }
    };

    const initialTimer = window.setTimeout(() => {
      void check();
    }, 800);
    const intervalId = window.setInterval(() => {
      void check();
    }, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      active = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [topicsKey, intervalMs, enabled]);
}
