"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ArrowLeft, Printer } from "lucide-react";

export function InvoiceToolbar({
  backHref,
  backLabel,
  title,
  autoPrint,
}: {
  backHref: string;
  backLabel: string;
  title: string;
  autoPrint: boolean;
}) {
  useEffect(() => {
    if (!autoPrint) return;
    let cancelled = false;
    const imagesReady = Array.from(document.images)
      .filter((img) => !img.complete)
      .map(
        (img) =>
          new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          }),
      );
    Promise.all([document.fonts.ready, ...imagesReady]).then(() => {
      if (!cancelled) window.print();
    });
    return () => {
      cancelled = true;
    };
  }, [autoPrint]);

  return (
    <div className="print:hidden sticky top-0 z-10 border-b border-sand bg-white/90 backdrop-blur">
      <div className="mx-auto max-w-[210mm] flex items-center justify-between gap-3 px-4 py-3">
        <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-medium text-black/60 hover:text-brand">
          <ArrowLeft size={16} /> {backLabel}
        </Link>
        <span className="hidden sm:block text-sm text-black/50">{title}</span>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark focus-ring"
        >
          <Printer size={16} /> Print
        </button>
      </div>
    </div>
  );
}
