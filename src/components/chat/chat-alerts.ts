"use client";

import { useSyncExternalStore } from "react";

// Optional desktop alerts for staff: a browser notification when new customer messages arrive while the admin
// tab is in the background. The choice is remembered per browser (localStorage); permission is the browser's.
const KEY = "sutora:chat-alerts";
const EVENT = "sutora:chat-alerts-changed";
/** Fired to make the unread badge re-check right away (e.g. after reading a conversation). */
export const UNREAD_REFRESH_EVENT = "sutora:chat-unread-refresh";

export type AlertState = "unsupported" | "blocked" | "on" | "off";

function snapshot(): AlertState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  try {
    return Notification.permission === "granted" && localStorage.getItem(KEY) === "1" ? "on" : "off";
  } catch {
    return "off";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Current alert state; `null` during server rendering / hydration. */
export function useAlertState(): AlertState | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** Turns alerts on (asking the browser for permission the first time) or off. Returns the resulting state. */
export async function setAlerts(on: boolean): Promise<AlertState> {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  try {
    if (on && Notification.permission === "default") await Notification.requestPermission();
    if (on && Notification.permission === "granted") localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // storage unavailable: the state below tells the truth
  }
  window.dispatchEvent(new Event(EVENT));
  return snapshot();
}

/** Shows the "new messages" notification (best effort: some mobile browsers only allow service-worker notifications). */
export function notifyNewMessages(unreadMessages: number) {
  try {
    const note = new Notification("Sutora live chat", {
      body: unreadMessages === 1 ? "A customer sent a new message." : `${unreadMessages} unread customer messages.`,
      tag: "sutora-chat", // a newer alert replaces the older one
      icon: "/icon.svg",
    });
    note.onclick = () => {
      window.focus();
      if (!window.location.pathname.startsWith("/admin/chat")) window.open("/admin/chat", "_self");
      note.close();
    };
  } catch {
    // ignore
  }
}
