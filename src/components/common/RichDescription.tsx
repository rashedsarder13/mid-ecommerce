"use client";

import { useEffect, useRef, useState } from "react";
import { looksLikeHtml } from "@/lib/richtext";

const COLLAPSED_HEIGHT = 260; // px

/** Renders a product description with a "See more" toggle. HTML input is sanitised server-side by sanitizeRichHtml. */
export function RichDescription({ html }: { html: string }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  const isHtml = looksLikeHtml(html);

  // Images load after the first paint, so watch the content height instead of measuring once.
  useEffect(() => {
    const node = contentRef.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setOverflowing(node.scrollHeight > COLLAPSED_HEIGHT + 24));
    observer.observe(node);
    return () => observer.disconnect();
  }, [html]);

  if (!html.trim()) {
    return <p className="text-sm text-black/50">No description available for this product.</p>;
  }

  const collapsed = overflowing && !expanded;

  return (
    <div>
      <div className="relative">
        <div
          ref={contentRef}
          className="rich-content overflow-hidden transition-[max-height] duration-300"
          style={collapsed ? { maxHeight: COLLAPSED_HEIGHT } : undefined}
        >
          {isHtml ? (
            <div dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <p className="whitespace-pre-line">{html}</p>
          )}
        </div>
        {collapsed && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white to-transparent"
            aria-hidden="true"
          />
        )}
      </div>
      {overflowing && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-2 text-sm font-semibold text-brand hover:underline focus-ring rounded"
        >
          {expanded ? "See less" : "See more"}
        </button>
      )}
    </div>
  );
}
