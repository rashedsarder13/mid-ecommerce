"use client";

import { startTransition, useActionState, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { changePasswordAction, type ChangePasswordState } from "@/lib/actions/auth";

const initialState: ChangePasswordState = { error: null };

const inputClass =
  "w-full rounded-xl border border-sand px-4 pr-10 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand";

function PasswordField({
  id,
  label,
  autoComplete,
  minLength,
  hint,
}: {
  id: string;
  label: string;
  autoComplete: string;
  minLength?: number;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium mb-1">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          minLength={minLength}
          className={inputClass}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-black/40 hover:text-black/70"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {hint && <p className="text-xs text-black/50 mt-1">{hint}</p>}
    </div>
  );
}

export function ChangePasswordForm() {
  const [state, formAction, isPending] = useActionState(changePasswordAction, initialState);

  // Dispatching from onSubmit (not <form action>) keeps the typed values when the action returns an error.
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="surface rounded-2xl p-6 max-w-lg flex flex-col gap-4">
      <PasswordField id="oldPassword" label="Current password" autoComplete="current-password" />
      <PasswordField
        id="newPassword"
        label="New password"
        autoComplete="new-password"
        minLength={8}
        hint="At least 8 characters."
      />
      <PasswordField id="confirmPassword" label="Confirm new password" autoComplete="new-password" minLength={8} />
      {state.error && (
        <p className="text-sm font-medium text-red-600" role="alert">
          {state.error}
        </p>
      )}
      <p className="text-xs text-black/50">
        You&apos;ll be signed out of all devices and asked to log in again with your new password.
      </p>
      <div>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center gap-2 bg-brand text-white font-semibold rounded-full px-6 py-2.5 hover:bg-brand-dark disabled:opacity-60"
        >
          {isPending && <Loader2 size={16} className="animate-spin" />}
          {isPending ? "Changing..." : "Change Password"}
        </button>
      </div>
    </form>
  );
}
