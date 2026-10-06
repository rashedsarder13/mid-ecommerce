"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { adminChat, type UnreadCount } from "@/components/chat/admin-api";
import { notifyNewMessages, UNREAD_REFRESH_EVENT, useAlertState } from "@/components/chat/chat-alerts";
import { usePoller } from "@/components/chat/use-poller";

const POLL_MS = 20_000;

/**
 * Number of unread customer messages, for the sidebar badge. Checks every 20 s (errors are ignored; it keeps the last
 * value). It pauses while the tab is hidden, except when desktop alerts are on: then it keeps checking so it can
 * notify staff of new messages.
 */
export function useChatUnread(): number {
  const [count, setCount] = useState(0);
  const alertState = useAlertState();
  const alertsOn = alertState === "on";
  const alertsRef = useRef(alertsOn);
  const previous = useRef<number | null>(null);

  useEffect(() => {
    alertsRef.current = alertsOn;
  }, [alertsOn]);

  const check = useCallback(async (): Promise<boolean> => {
    try {
      const { data } = await adminChat<UnreadCount>("/unread-count");
      const total = data.messages;
      setCount(total);
      if (alertsRef.current && document.hidden && previous.current !== null && total > previous.current) notifyNewMessages(total);
      previous.current = total;
      return true;
    } catch {
      return false;
    }
  }, []);

  const checkNow = usePoller(check, { intervalMs: POLL_MS, enabled: true, immediate: true, pauseWhenHidden: !alertsOn });

  useEffect(() => {
    window.addEventListener(UNREAD_REFRESH_EVENT, checkNow);
    return () => window.removeEventListener(UNREAD_REFRESH_EVENT, checkNow);
  }, [checkNow]);

  return count;
}
