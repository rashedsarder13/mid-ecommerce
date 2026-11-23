"use server";

import { adminApi, actionError } from "@/lib/server/api";
import { revalidateStorefront } from "@/lib/actions/revalidate";
import { ActionResult } from "@/lib/actions/products";

/** Only the fields the backend stores. */
export type StoreSettingsPayload = {
  phone: string;
  email: string;
  address: string;
  logo: string;
  lowStockThreshold: number;
};

export async function saveStoreSettingsAction(payload: StoreSettingsPayload): Promise<ActionResult> {
  try {
    await adminApi("/admin-app/settings", {
      method: "PATCH",
      body: {
        phone: payload.phone.trim(),
        email: payload.email.trim(),
        address: payload.address.trim(),
        logo: payload.logo.trim(),
        lowStockThreshold: payload.lowStockThreshold,
      },
    });
  } catch (err) {
    return { ok: false, error: actionError(err, "Failed to save settings.") };
  }
  revalidateStorefront();
  return { ok: true };
}
