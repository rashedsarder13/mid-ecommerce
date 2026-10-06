"use client";

import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleHelp, Info, TriangleAlert } from "lucide-react";
import { DialogRequest, useDialogStore } from "@/lib/store/dialog";

/**
 * Renders the dialogs requested through confirmDialog / alertDialog / promptDialog.
 * Uses the native <dialog> element for the modal behaviour: focus is trapped inside,
 * Esc cancels, and the rest of the page is inert while it is open.
 */
export function DialogHost() {
  const current = useDialogStore((s) => s.queue[0]);
  const shift = useDialogStore((s) => s.shift);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!current || !dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, [current]);

  function finish(confirmed: boolean, value?: string) {
    if (!current) return;
    if (current.kind === "confirm") current.resolve(confirmed);
    else if (current.kind === "prompt") current.resolve(confirmed ? value ?? "" : null);
    else current.resolve();
    ref.current?.close();
    shift();
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="app-dialog-title"
      onCancel={(e) => {
        e.preventDefault(); // Esc: resolve through finish() so the caller's promise settles
        finish(false);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) finish(false); // click on the backdrop
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px] app-dialog"
    >
      {current && <DialogBody key={current.id} request={current} onFinish={finish} />}
    </dialog>
  );
}

function DialogBody({ request, onFinish }: { request: DialogRequest; onFinish: (confirmed: boolean, value?: string) => void }) {
  const [value, setValue] = useState(request.kind === "prompt" ? request.defaultValue ?? "" : "");
  const danger = request.tone === "danger";
  const Icon = danger ? TriangleAlert : request.kind === "alert" ? Info : request.kind === "prompt" ? CircleHelp : CircleAlert;
  const confirmLabel = request.confirmLabel ?? (request.kind === "alert" ? "OK" : "Confirm");
  const cancelLabel = request.kind !== "alert" ? request.cancelLabel ?? "Cancel" : null;

  return (
    <form
      method="dialog"
      onSubmit={(e) => {
        e.preventDefault();
        onFinish(true, value);
      }}
      className="flex flex-col gap-5 p-6"
    >
      <div className="flex gap-4">
        <span
          className={`flex size-11 shrink-0 items-center justify-center rounded-full ${
            danger ? "bg-red-50 text-red-600" : "bg-brand/10 text-brand"
          }`}
          aria-hidden="true"
        >
          <Icon size={22} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-1">
          <h2 id="app-dialog-title" className="font-display text-lg font-semibold leading-snug">
            {request.title}
          </h2>
          {request.message && <div className="text-sm leading-relaxed text-black/60">{request.message}</div>}
          {request.kind === "prompt" && (
            <label className="mt-2 flex flex-col gap-1">
              {request.inputLabel && <span className="text-xs font-medium text-black/60">{request.inputLabel}</span>}
              <input
                data-autofocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                placeholder={request.placeholder}
                className="w-full rounded-xl border border-sand px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </label>
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {cancelLabel && (
          <button
            type="button"
            onClick={() => onFinish(false)}
            // Destructive dialogs start on Cancel so a stray Enter does not delete anything.
            data-autofocus={danger ? true : undefined}
            className="rounded-full border border-sand px-5 py-2.5 text-sm font-medium hover:bg-sand focus-ring"
          >
            {cancelLabel}
          </button>
        )}
        <button
          type="submit"
          data-autofocus={!danger && request.kind !== "prompt" ? true : undefined}
          className={`rounded-full px-5 py-2.5 text-sm font-semibold text-white transition-colors focus-ring ${
            danger ? "bg-red-600 hover:bg-red-700" : "bg-brand hover:bg-brand-dark"
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </form>
  );
}
