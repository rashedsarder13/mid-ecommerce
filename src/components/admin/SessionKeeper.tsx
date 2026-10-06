"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const LOCK_NAME = "weavers-admin-session";
const RETRY_SECONDS = 15;
const WAKE_THROTTLE_MS = 10_000;

type SessionReply = { ok: boolean; expiresIn?: number; lead?: number };

/** Runs `task` while holding a lock shared by every tab, so only one refresh is in flight per browser. */
function withSessionLock<T>(task: () => Promise<T>): Promise<T> {
  // locks.request resolves with the callback's awaited result; the DOM typings nest the promise.
  if (typeof navigator !== "undefined" && navigator.locks) return navigator.locks.request(LOCK_NAME, task) as unknown as Promise<T>;
  return task();
}

/**
 * Keeps the admin session alive while an admin page is open. It asks /admin/session, which refreshes
 * the tokens when the access token is close to expiring and replies with how long the current one has
 * left; the next check is scheduled from that reply (no reliance on this device's clock). It also checks
 * right away when the tab wakes up (sleep, background tab). The backend's refresh tokens work only once,
 * so the calls are serialised across tabs.
 */
export function SessionKeeper() {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let running = false;
    let lastCheck = 0;

    const schedule = (seconds: number) => {
      clearTimeout(timer);
      timer = setTimeout(check, Math.max(seconds, 1) * 1000);
    };

    async function check() {
      if (stopped || running) return;
      running = true;
      lastCheck = Date.now();
      const reply = await withSessionLock(async () => {
        const res = await fetch("/admin/session", { method: "POST", cache: "no-store" }).catch(() => null);
        if (!res) return { status: 0, body: null };
        return { status: res.status, body: (await res.json().catch(() => null)) as SessionReply | null };
      });
      running = false;
      if (stopped) return;

      if (reply.status === 401) {
        stopped = true;
        router.replace(`/admin/login?from=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      const { expiresIn, lead } = reply.body ?? {};
      if (!reply.body?.ok || typeof expiresIn !== "number" || typeof lead !== "number") return schedule(RETRY_SECONDS);
      schedule(expiresIn - lead);
    }

    const onWake = () => {
      if (document.visibilityState === "visible" && Date.now() - lastCheck > WAKE_THROTTLE_MS) check();
    };
    check();
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    window.addEventListener("online", onWake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
    };
  }, [router]);

  return null;
}
