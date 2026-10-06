"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const TAWK_SRC = "https://embed.tawk.to/6ac0a8fb4c15e434c5abba62/1k40986d3";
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

  // Load once. Tawk reads customStyle only while starting up, so it is set before the script is added.
  useEffect(() => {
    if (document.getElementById(SCRIPT_ID)) return;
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
    script.src = TAWK_SRC;
    script.charset = "UTF-8";
    script.setAttribute("crossorigin", "*");
    document.body.appendChild(script);
  }, []);

  useEffect(() => {
    applyVisibility(pathname);
  }, [pathname]);

  return null;
}
