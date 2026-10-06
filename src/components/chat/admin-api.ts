"use client";

import { useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import type { ChatMessage, ChatSender, ChatStatus } from "@/components/chat/chat-utils";

// Browser-side calls from the admin chat pages. They use the public REST face of the in-process API
// (same origin, so the httpOnly admin session cookie is sent automatically).
const BASE = "/api/v1/ecommerce-svc/admin-app/chat";
const SESSION_LOCK = "sutora-admin-session"; // shared with <SessionKeeper />: one token refresh at a time per browser

export const LOGIN_URL = "/admin/login?from=/admin/chat";

export type AdminConversation = {
  id: string;
  visitorName: string;
  visitorPhone: string | null;
  status: ChatStatus;
  lastMessageAt: string;
  lastMessagePreview: string;
  lastSender: ChatSender | null;
  unreadForAdmin: number;
  createdAt: string;
  pageUrl: string | null;
};

export type UnreadCount = { conversations: number; messages: number };
export type ConversationDetail = { conversation: AdminConversation; messages: ChatMessage[] };

export class AdminChatError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
    this.name = "AdminChatError";
  }
}

/** Asks /admin/session to refresh the tokens (it does nothing when they are still fresh). */
async function refreshSession(): Promise<void> {
  const run = async () => {
    await fetch("/admin/session", { method: "POST", cache: "no-store", credentials: "same-origin" }).catch(() => null);
  };
  if (typeof navigator !== "undefined" && navigator.locks) await navigator.locks.request(SESSION_LOCK, run);
  else await run();
}

type Options = { method?: "GET" | "POST" | "PATCH" | "DELETE"; query?: Record<string, string | number | undefined>; body?: unknown };

/**
 * Calls an admin chat endpoint. A 401 triggers one session refresh and one retry; a second 401 throws an
 * AdminChatError(401) for the caller to send the admin to the login page.
 */
export async function adminChat<T>(path: string, options: Options = {}): Promise<{ data: T; pagination?: { totalItems: number; totalPages: number } }> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options.query ?? {})) if (value !== undefined && value !== "") params.set(key, String(value));
  const url = `${BASE}${path}${params.size > 0 ? `?${params}` : ""}`;
  const send = () =>
    fetch(url, {
      method: options.method ?? "GET",
      headers: options.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      credentials: "same-origin",
    });

  let res = await send();
  if (res.status === 401) {
    await refreshSession();
    res = await send();
  }
  const json = (await res.json().catch(() => null)) as { data?: T; pagination?: { totalItems: number; totalPages: number }; message?: string } | null;
  if (!res.ok) throw new AdminChatError(json?.message || `Request failed (${res.status})`, res.status);
  return { data: json?.data as T, pagination: json?.pagination };
}

/** Returns a function that sends the admin to the login page when an error means "session over". True if it did. */
export function useSessionGuard(): (error: unknown) => boolean {
  const router = useRouter();
  const redirected = useRef(false);
  return useCallback(
    (error: unknown) => {
      if (!(error instanceof AdminChatError) || error.status !== 401) return false;
      if (!redirected.current) {
        redirected.current = true;
        router.replace(LOGIN_URL);
      }
      return true;
    },
    [router]
  );
}
