"use server";

import { adminApi, actionError } from "@/lib/server/api";
import { revalidateStorefront } from "@/lib/actions/revalidate";
import { ActionResult } from "@/lib/actions/products";

export type HomeSectionInput = { categoryId: string; serial: number; label: string };

const MAX_SECTIONS = 6; // backend limit

/**
 * Homepage sections = the backend's "feature categories" (category + serial, max 6). The section title is
 * kept in the category's `campaigns` field, since the feature API has no label of its own.
 */
export async function saveHomeSectionsAction(
  sections: HomeSectionInput[],
  previousCategoryIds: string[]
): Promise<ActionResult> {
  if (sections.length > MAX_SECTIONS) return { ok: false, error: `You can show at most ${MAX_SECTIONS} sections.` };
  const ids = sections.map((s) => s.categoryId);
  if (ids.some((id) => !id)) return { ok: false, error: "Choose a category for every section." };
  if (new Set(ids).size !== ids.length) return { ok: false, error: "Each category can be used only once." };
  const serials = sections.map((s) => s.serial);
  if (serials.some((n) => !Number.isInteger(n) || n < 1 || n > MAX_SECTIONS)) {
    return { ok: false, error: `Serial must be a whole number from 1 to ${MAX_SECTIONS}.` };
  }
  if (new Set(serials).size !== serials.length) return { ok: false, error: "Each section needs a different serial." };

  try {
    await adminApi("/admin-app/categories/feature", {
      method: "PUT",
      body: { categories: sections.map((s) => ({ categoryId: Number(s.categoryId), serial: s.serial })) },
    });
    // Save the custom labels; clear the label of categories that are no longer sections.
    const removed = previousCategoryIds.filter((id) => !ids.includes(id));
    await Promise.all([
      ...sections.map((s) =>
        adminApi(`/admin-app/categories/${encodeURIComponent(s.categoryId)}`, { method: "PATCH", body: { campaigns: s.label.trim() } })
      ),
      ...removed.map((id) => adminApi(`/admin-app/categories/${encodeURIComponent(id)}`, { method: "PATCH", body: { campaigns: "" } })),
    ]);
  } catch (err) {
    return { ok: false, error: actionError(err, "Failed to save sections.") };
  }
  revalidateStorefront();
  return { ok: true };
}
