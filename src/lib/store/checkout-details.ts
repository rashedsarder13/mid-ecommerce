"use client";

import { useSyncExternalStore } from "react";
import type { DeliveryArea } from "@/lib/delivery";

/**
 * Delivery details from the shopper's last order, kept on this device only (localStorage) so the next
 * checkout is filled in straight away. On other devices the phone lookup fills the name and address instead.
 */
export type SavedCheckoutDetails = {
  fullName: string;
  phone: string;
  area: DeliveryArea;
  address: string;
};

const KEY = "weavers:checkout-details";

export function saveCheckoutDetails(details: SavedCheckoutDetails) {
  try {
    localStorage.setItem(KEY, JSON.stringify(details));
  } catch {
    /* storage unavailable: the next checkout simply starts empty */
  }
}

export function clearCheckoutDetails() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}

function parse(raw: string | null): SavedCheckoutDetails | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<SavedCheckoutDetails>;
    if (typeof d.phone !== "string" || typeof d.address !== "string") return null;
    return {
      fullName: typeof d.fullName === "string" ? d.fullName : "",
      phone: d.phone,
      area: d.area === "OUTSIDE" ? "OUTSIDE" : "INSIDE",
      address: d.address,
    };
  } catch {
    return null;
  }
}

// useSyncExternalStore needs the same object back while the stored value is unchanged.
let cached: { raw: string | null; value: SavedCheckoutDetails | null } = { raw: null, value: null };

function snapshot(): SavedCheckoutDetails | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    /* storage unavailable */
  }
  if (raw !== cached.raw) cached = { raw, value: parse(raw) };
  return cached.value;
}

const subscribe = () => () => {};

/** The saved details: null on the server and during hydration, then whatever this device has stored. */
export function useSavedCheckoutDetails() {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}
