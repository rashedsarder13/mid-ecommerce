"use client";

import { useLayoutEffect, useRef } from "react";
import { CircleAlert, RotateCw, X } from "lucide-react";
import { clockTime, dayLabel, sameDay, type ChatSender, type ThreadMessage } from "@/components/chat/chat-utils";

type Props = {
  messages: ThreadMessage[];
  /** Whose messages sit on the right (the viewer's own). */
  self: Exclude<ChatSender, "system">;
  /** Current time from state (keeps rendering pure); used for "Today" / "Yesterday". */
  nowMs: number;
  timeZone?: string;
  onRetry: (key: string) => void;
  onDiscard: (key: string) => void;
  /** Shown instead of the list when there are no messages. */
  empty?: React.ReactNode;
  label: string;
  className?: string;
};

/** Keeps a scroll container at its bottom as `dep` changes, unless the reader scrolled up (`force` overrides that). */
function useStickToBottom(dep: unknown, force: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && (stuck.current || force)) {
      el.scrollTop = el.scrollHeight;
      stuck.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dep]);
  const onScroll = () => {
    const el = ref.current;
    if (el) stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };
  return { ref, onScroll };
}

/** The message bubbles of a thread: day separators, time stamps, retry for unsent messages. */
export function ChatMessageList({ messages, self, nowMs, timeZone, onRetry, onDiscard, empty, label, className = "" }: Props) {
  const last = messages[messages.length - 1];
  // A message the viewer just sent always scrolls into view.
  const justSent = !!last && last.sender === self && last.state !== "sent";
  const { ref, onScroll } = useStickToBottom(`${messages.length}:${last?.state ?? ""}`, justSent);

  return (
    <div
      ref={ref}
      onScroll={onScroll}
      role="log"
      aria-live="polite"
      aria-label={label}
      className={`flex flex-col gap-1.5 overflow-y-auto overscroll-contain px-4 py-4 ${className}`}
    >
      {messages.length === 0 && empty}
      {messages.map((m, i) => {
        const prev = messages[i - 1];
        const newDay = !prev || !sameDay(prev.createdAt, m.createdAt, timeZone);
        return (
          <div key={m.key} className="flex flex-col gap-1.5">
            {newDay && (
              <div className="my-2 flex items-center justify-center">
                <span className="rounded-full bg-sand/70 px-3 py-0.5 text-[11px] font-medium text-black/50">
                  {dayLabel(m.createdAt, nowMs, timeZone)}
                </span>
              </div>
            )}
            <Bubble message={m} mine={m.sender === self} timeZone={timeZone} onRetry={onRetry} onDiscard={onDiscard} />
          </div>
        );
      })}
    </div>
  );
}

function Bubble({
  message,
  mine,
  timeZone,
  onRetry,
  onDiscard,
}: {
  message: ThreadMessage;
  mine: boolean;
  timeZone?: string;
  onRetry: (key: string) => void;
  onDiscard: (key: string) => void;
}) {
  if (message.sender === "system") {
    return (
      <p className="mx-auto max-w-[90%] whitespace-pre-wrap break-words text-center text-xs leading-relaxed text-black/50">
        {message.body}
      </p>
    );
  }
  const failed = message.state === "failed";
  return (
    <div className={`flex flex-col gap-0.5 ${mine ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
          mine ? "rounded-br-md bg-brand text-white" : "rounded-bl-md bg-sand text-ink"
        } ${message.state === "sending" ? "opacity-70" : ""} ${failed ? "ring-2 ring-red-300" : ""}`}
      >
        {message.body}
      </div>
      {failed ? (
        <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5 text-[11px] text-red-600" role="alert">
          <CircleAlert size={12} aria-hidden="true" />
          <span>{message.error ?? "Not sent."}</span>
          <button
            type="button"
            onClick={() => onRetry(message.key)}
            className="inline-flex items-center gap-1 rounded font-semibold underline underline-offset-2 hover:text-red-700 focus-ring"
          >
            <RotateCw size={11} aria-hidden="true" /> Retry
          </button>
          <button
            type="button"
            onClick={() => onDiscard(message.key)}
            className="inline-flex items-center gap-0.5 rounded text-black/50 underline underline-offset-2 hover:text-black/70 focus-ring"
            aria-label="Discard this message"
          >
            <X size={11} aria-hidden="true" /> Discard
          </button>
        </div>
      ) : (
        <span className="px-1 text-[10px] text-black/40">
          {message.state === "sending" ? "Sending…" : clockTime(message.createdAt, timeZone)}
        </span>
      )}
    </div>
  );
}
