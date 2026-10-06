"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Optional alternative to the built-in chat (NEXT_PUBLIC_CHAT_PROVIDER=tawk). The ids come from your own Tawk.to
// account: the embed URL is https://embed.tawk.to/<PROPERTY_ID>/<WIDGET_ID>. Nothing is loaded when they are unset.
const PROPERTY_ID = process.env.NEXT_PUBLIC_TAWK_PROPERTY_ID?.trim() ?? "";
const WIDGET_ID = process.env.NEXT_PUBLIC_TAWK_WIDGET_ID?.trim() ?? "";
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const SCRIPT_ID = "tawk-embed";

type TawkApi = {
  onLoad?: () => void;
  hideWidget?: () => void;
  showWidget?: () => void;
  customStyle?: unknown;
};

declare global {
  interface Window {
    Tawk_API?: TawkApi;
    Tawk_LoadStart?: Date;
  }
}

// Checkout stays focused (its pinned Place Order bar sits where the widget would be).
const hiddenOn = (pathname: string) => pathname.startsWith("/checkout");

function applyVisibility(pathname: string) {
  const api = window.Tawk_API;
  if (hiddenOn(pathname)) api?.hideWidget?.();
  else api?.showWidget?.();
}

/** Tawk.to live chat for the storefront. */
export function TawkChat() {
  const pathname = usePathname() ?? "";
  const configured = ID_PATTERN.test(PROPERTY_ID) && ID_PATTERN.test(WIDGET_ID);

  // Load once. Tawk reads customStyle only while starting up, so it is set before the script is added.
  useEffect(() => {
    if (!configured || document.getElementById(SCRIPT_ID)) return;
    const api = (window.Tawk_API ??= {});
    window.Tawk_LoadStart = new Date();
    api.customStyle = {
      visibility: {
        desktop: { position: "br", xOffset: 20, yOffset: 20 },
        // Phones: above the bottom tab bar (4.25rem) and the product page's purchase bar.
        mobile: { position: "br", xOffset: 12, yOffset: 76 },
      },
    };
    api.onLoad = () => applyVisibility(window.location.pathname);
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.async = true;
    script.src = `https://embed.tawk.to/${PROPERTY_ID}/${WIDGET_ID}`;
    script.charset = "UTF-8";
    script.setAttribute("crossorigin", "*");
    document.body.appendChild(script);
  }, [configured]);

  useEffect(() => {
    if (configured) applyVisibility(pathname);
  }, [configured, pathname]);

  return null;
}
