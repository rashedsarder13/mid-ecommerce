"use client";

import { useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { setAlerts, useAlertState } from "@/components/chat/chat-alerts";

/** "Enable desktop alerts": a browser notification when customer messages arrive while this tab is in the background. */
export function ChatAlertsToggle() {
  const state = useAlertState();
  const [busy, setBusy] = useState(false);

  if (state === null || state === "unsupported") return null;

  if (state === "blocked") {
    return (
      <p className="flex items-center gap-2 text-xs text-black/50" title="Allow notifications for this site in your browser settings, then reload.">
        <BellOff size={14} aria-hidden="true" /> Desktop alerts are blocked in your browser settings
      </p>
    );
  }

  const on = state === "on";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await setAlerts(!on);
        setBusy(false);
      }}
      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors focus-ring disabled:opacity-60 ${
        on ? "border-brand bg-brand/10 text-brand" : "border-sand bg-white text-black/65 hover:bg-sand"
      }`}
    >
      {on ? <Bell size={14} aria-hidden="true" /> : <BellOff size={14} aria-hidden="true" />}
      {on ? "Desktop alerts on" : "Enable desktop alerts"}
    </button>
  );
}
