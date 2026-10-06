"use client";

import { useRef } from "react";
import { Phone } from "lucide-react";
import { sanitizeBangladeshPhoneInput } from "@/lib/validation";
import { telHref } from "@/components/chat/chat-utils";

export type PrechatForm = { name: string; phone: string; message: string };
export type PrechatErrors = Partial<Record<keyof PrechatForm | "form", string>>;

export const TOPICS = ["Where is my order?", "Product question", "Delivery charges", "Bulk / wholesale"];

export const NAME_MAX = 60;
export const MESSAGE_MAX = 1000;

type Props = {
  form: PrechatForm;
  errors: PrechatErrors;
  busy: boolean;
  phone?: string;
  autoFocus: boolean;
  onChange: (form: PrechatForm) => void;
  /** Sets (or, without a message, clears) the error shown for a field. */
  setError: (field: keyof PrechatErrors, message?: string) => void;
  onSubmit: () => void;
};

const inputClass =
  "w-full rounded-xl border bg-white px-3.5 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-brand sm:text-sm";

/** The start-a-chat form: greeting, quick topics, name / phone / message. */
export function ChatPrechat({ form, errors, busy, phone, autoFocus, onChange, setError, onSubmit }: Props) {
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const set = (patch: Partial<PrechatForm>) => onChange({ ...form, ...patch });

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4">
        <div className="max-w-[88%] rounded-2xl rounded-bl-md bg-sand px-3.5 py-2.5 text-sm leading-relaxed text-ink">
          Hi there! Ask us anything about yarn, hooks, orders or delivery. A real person from Sutora will reply right here.
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Quick topics">
          {TOPICS.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => {
                set({ message: topic });
                setError("message");
                messageRef.current?.focus();
              }}
              className="rounded-full border border-brand/25 bg-brand/5 px-3 py-1.5 text-xs font-medium text-brand transition-colors hover:bg-brand/10 focus-ring"
            >
              {topic}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-black/60">Your name</span>
            <input
              value={form.name}
              maxLength={NAME_MAX}
              autoComplete="name"
              autoFocus={autoFocus}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "chat-name-error" : undefined}
              onChange={(e) => {
                set({ name: e.target.value });
                setError("name");
              }}
              className={`${inputClass} ${errors.name ? "border-red-400" : "border-sand"}`}
            />
            {errors.name && (
              <span id="chat-name-error" className="text-xs text-red-600" role="alert">
                {errors.name}
              </span>
            )}
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-black/60">
              Phone <span className="font-normal text-black/40">(optional, so we can call you back)</span>
            </span>
            <input
              value={form.phone}
              inputMode="tel"
              autoComplete="tel"
              placeholder="01712345678"
              aria-invalid={!!errors.phone}
              aria-describedby={errors.phone ? "chat-phone-error" : undefined}
              onChange={(e) => {
                const result = sanitizeBangladeshPhoneInput(e.target.value, form.phone);
                set({ phone: result.value });
                setError("phone", result.error);
              }}
              className={`${inputClass} ${errors.phone ? "border-red-400" : "border-sand"}`}
            />
            {errors.phone && (
              <span id="chat-phone-error" className="text-xs text-red-600" role="alert">
                {errors.phone}
              </span>
            )}
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-black/60">How can we help?</span>
            <textarea
              ref={messageRef}
              value={form.message}
              rows={3}
              maxLength={MESSAGE_MAX}
              aria-invalid={!!errors.message}
              aria-describedby={errors.message ? "chat-message-error" : undefined}
              onChange={(e) => {
                set({ message: e.target.value });
                setError("message");
              }}
              className={`${inputClass} resize-none ${errors.message ? "border-red-400" : "border-sand"}`}
            />
            <span className="flex items-start justify-between gap-2">
              <span id="chat-message-error" className="text-xs text-red-600" role={errors.message ? "alert" : undefined}>
                {errors.message}
              </span>
              {form.message.length >= MESSAGE_MAX * 0.9 && (
                <span className="ml-auto text-[11px] text-black/45">
                  {form.message.length}/{MESSAGE_MAX}
                </span>
              )}
            </span>
          </label>
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t border-sand bg-white px-4 pb-4 pt-3 max-lg:pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        {errors.form && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
            {errors.form}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-brand px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-dark disabled:opacity-60 focus-ring"
        >
          {busy ? "Starting…" : "Start chat"}
        </button>
        {phone && (
          <p className="flex items-center justify-center gap-1.5 text-xs text-black/55">
            <Phone size={13} aria-hidden="true" />
            Prefer to talk?{" "}
            <a href={telHref(phone)} className="font-semibold text-brand underline underline-offset-2">
              Call {phone}
            </a>
          </p>
        )}
      </div>
    </form>
  );
}
