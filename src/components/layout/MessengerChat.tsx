"use client";

import { usePathname } from "next/navigation";

/**
 * Floating "Chat with us" button that opens a Messenger conversation with the store's Facebook Page.
 * Meta retired the embedded Messenger chat plugin in 2024; m.me links open the Messenger app on phones
 * and messenger.com on desktop.
 */
export function MessengerChat({ page }: { page: string }) {
  const pathname = usePathname() ?? "";
  // Checkout stays focused (its pinned Place Order bar sits where the button would be).
  if (pathname.startsWith("/checkout")) return null;
  // Mobile: above the bottom tab bar, or the purchase bar on product pages.
  const isProductDetail = /^\/products\/[^/]+$/.test(pathname);

  return (
    <a
      href={`https://m.me/${encodeURIComponent(page)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on Messenger"
      className={`group fixed right-4 z-30 flex items-center gap-2 lg:right-6 lg:bottom-6 ${
        isProductDetail
          ? "bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))]"
          : "bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))]"
      }`}
    >
      <span className="pointer-events-none hidden rounded-full bg-white px-3 py-1.5 text-sm font-medium text-ink shadow-lg ring-1 ring-black/5 opacity-0 translate-x-2 transition-all group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 lg:block">
        Chat with us
      </span>
      <span className="flex size-14 items-center justify-center rounded-full bg-gradient-to-br from-[#00B2FF] via-[#7A5CFF] to-[#FF5CA8] text-white shadow-xl transition-transform group-hover:scale-105 group-active:scale-95">
        <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true">
          <path d="M12 2C6.36 2 2 6.13 2 11.7c0 2.91 1.19 5.44 3.14 7.17.16.13.26.35.27.57l.05 1.78c.04.57.61.94 1.13.71l1.98-.87c.17-.06.36-.09.53-.06.9.27 1.9.4 2.9.4 5.64 0 10-4.13 10-9.7C22 6.13 17.64 2 12 2m6 7.46-2.94 4.67c-.47.73-1.47.92-2.17.37l-2.34-1.73a.6.6 0 0 0-.72 0l-3.16 2.4c-.42.33-.97-.17-.68-.63l2.94-4.67c.47-.73 1.47-.92 2.17-.4l2.34 1.76a.6.6 0 0 0 .72 0l3.16-2.4c.42-.33.97.17.68.63" />
        </svg>
      </span>
    </a>
  );
}
