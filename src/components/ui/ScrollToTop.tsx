"use client";

import { useLayoutEffect } from "react";

// Product → product navigation (e.g. from "You May Also Like") can leave the window mid-page,
// because Next only scrolls when the new page's top is out of view. Glide each product back to the top.
export function ScrollToTop() {
  useLayoutEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "instant" : "smooth" });
  }, []);
  return null;
}
