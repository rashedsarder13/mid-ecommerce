"use client";

import { useEffect } from "react";
import { EmptyState } from "@/components/ui/EmptyState";

/** Shown when a page's data can't be loaded (e.g. the backend API is unreachable). */
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
      <EmptyState
        title="We couldn't load this page"
        description="Something went wrong while fetching the data. Please try again in a moment."
        action={
          <div className="flex flex-col items-center gap-3">
            <button onClick={() => retry()} className="bg-brand text-white rounded-full px-5 py-2.5 font-medium hover:bg-brand-dark">
              Try again
            </button>
            {error.digest && <p className="text-xs text-black/60">Error reference: {error.digest}</p>}
          </div>
        }
      />
    </div>
  );
}
