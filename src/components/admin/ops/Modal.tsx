"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** A modal <dialog> with the admin's look; closes on Escape and backdrop click unless `busy`. */
export function Modal({
  title,
  subtitle,
  onClose,
  busy = false,
  width = "28rem",
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  busy?: boolean;
  width?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    dialog?.querySelector<HTMLElement>("input:not([type=checkbox]),select,textarea")?.focus();
  }, []);
  const close = () => {
    if (busy) return;
    ref.current?.close();
    onClose();
  };
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      style={{ width: `min(${width}, calc(100vw - 2rem))` }}
      className="m-auto max-h-[calc(100dvh-2rem)] rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-[2px] app-dialog"
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold">{title}</h2>
            {subtitle && <p className="text-sm text-black/60 line-clamp-2">{subtitle}</p>}
          </div>
          <button type="button" onClick={close} aria-label="Close" className="-mr-1 rounded-full p-2 hover:bg-sand focus-ring">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
