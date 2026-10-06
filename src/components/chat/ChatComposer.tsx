"use client";

import { useLayoutEffect, useRef } from "react";
import { SendHorizontal } from "lucide-react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  maxLength: number;
  placeholder: string;
  label: string;
  /** Show the "n/max" counter from this length on. */
  counterFrom?: number;
  autoFocus?: boolean;
  /** Tallest the box grows before it scrolls (px). */
  maxHeight?: number;
  /** Lets the parent focus the box (e.g. after inserting a quick reply). */
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
};

/** Message box: Enter sends, Shift+Enter adds a line, the box grows with the text. */
export function ChatComposer({
  value,
  onChange,
  onSend,
  maxLength,
  placeholder,
  label,
  counterFrom = Math.floor(maxLength * 0.9),
  autoFocus,
  maxHeight = 120,
  inputRef,
}: Props) {
  const ownRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRef ?? ownRef;
  const canSend = value.trim().length > 0;

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  }, [value, maxHeight, textareaRef]);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          value={value}
          rows={1}
          maxLength={maxLength}
          autoFocus={autoFocus}
          aria-label={label}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends; Shift+Enter is a new line. Never send while an input method (e.g. Bangla) is composing.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
          className="min-h-[2.75rem] flex-1 resize-none rounded-2xl border border-sand bg-white px-4 py-2.5 text-base leading-snug focus:outline-none focus:ring-2 focus:ring-brand sm:text-sm"
        />
        <button
          type="button"
          onClick={onSend}
          disabled={!canSend}
          aria-label="Send message"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-black/15 focus-ring"
        >
          <SendHorizontal size={18} aria-hidden="true" />
        </button>
      </div>
      {value.length >= counterFrom && (
        <p className={`px-2 text-right text-[11px] ${value.length >= maxLength ? "text-red-600" : "text-black/45"}`} aria-live="polite">
          {value.length}/{maxLength}
        </p>
      )}
    </div>
  );
}
