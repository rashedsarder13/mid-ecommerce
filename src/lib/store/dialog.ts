import type { ReactNode } from "react";
import { create } from "zustand";

/**
 * Promise-based replacements for window.confirm / alert / prompt, rendered by <DialogHost />
 * in the store's own styling. Dialogs queue up and are shown one at a time.
 *
 *   if (!(await confirmDialog({ title: "Delete product?", tone: "danger" }))) return;
 */
export type DialogTone = "default" | "danger";

type BaseOptions = {
  title: string;
  message?: ReactNode;
  tone?: DialogTone;
  confirmLabel?: string;
};
export type ConfirmOptions = BaseOptions & { cancelLabel?: string };
export type AlertOptions = BaseOptions;
export type PromptOptions = ConfirmOptions & { inputLabel?: string; defaultValue?: string; placeholder?: string };

export type DialogRequest =
  | (ConfirmOptions & { id: number; kind: "confirm"; resolve: (ok: boolean) => void })
  | (AlertOptions & { id: number; kind: "alert"; resolve: () => void })
  | (PromptOptions & { id: number; kind: "prompt"; resolve: (value: string | null) => void });

type DialogState = {
  queue: DialogRequest[];
  push: (request: DialogRequest) => void;
  shift: () => void;
};

export const useDialogStore = create<DialogState>((set) => ({
  queue: [],
  push: (request) => set((s) => ({ queue: [...s.queue, request] })),
  shift: () => set((s) => ({ queue: s.queue.slice(1) })),
}));

let nextId = 0;

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => useDialogStore.getState().push({ ...options, id: nextId++, kind: "confirm", resolve }));
}

export function alertDialog(options: AlertOptions): Promise<void> {
  return new Promise((resolve) => useDialogStore.getState().push({ ...options, id: nextId++, kind: "alert", resolve }));
}

/** Resolves with the entered text, or null when cancelled. */
export function promptDialog(options: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => useDialogStore.getState().push({ ...options, id: nextId++, kind: "prompt", resolve }));
}
