"use server";

import { adminApi, actionError } from "@/lib/server/api";
import { revalidateStorefront } from "@/lib/actions/revalidate";
import { ActionResult } from "@/lib/actions/products";
import { getPolicyPage } from "@/lib/pages";

export type PagePayload = { slug: string; name: string; details: string };

/** The backend upserts by slug (or name), so this both creates and updates a page. */
export async function savePageAction(payload: PagePayload): Promise<ActionResult> {
  if (!getPolicyPage(payload.slug)) return { ok: false, error: "Unknown page." };
  const name = payload.name.trim();
  if (!name) return { ok: false, error: "Page title is required." };
  try {
    await adminApi("/admin-app/pages", {
      method: "POST",
      body: { name, slug: payload.slug, details: payload.details.trim() },
    });
  } catch (err) {
    return { ok: false, error: actionError(err, "Failed to save the page.") };
  }
  revalidateStorefront();
  return { ok: true };
}

/** Removes the saved content, so the storefront falls back to the default copy. */
export async function deletePageAction(id: string): Promise<ActionResult> {
  try {
    await adminApi(`/admin-app/pages/${encodeURIComponent(id)}`, { method: "DELETE" });
  } catch (err) {
    return { ok: false, error: actionError(err, "Failed to reset the page.") };
  }
  revalidateStorefront();
  return { ok: true };
}
