"use server";

import { adminApi, actionError } from "@/lib/server/api";
import { revalidateStorefront } from "@/lib/actions/revalidate";
import { ActionResult } from "@/lib/actions/products";

export type CategoryFormPayload = {
  name: string;
  slug: string;
  image: string;
};

function errorMessage(err: unknown, fallback: string): string {
  return actionError(err, fallback);
}

/** Fields that changed on an existing category (PATCH sends only these). */
export type CategoryPatch = { name?: string; slug?: string; image?: string };

export async function createCategoryAction(payload: CategoryFormPayload): Promise<ActionResult> {
  if (!payload.name.trim() || !payload.slug.trim()) {
    return { ok: false, error: "Name and slug are required." };
  }
  try {
    await adminApi("/admin-app/categories", {
      method: "POST",
      body: {
        name: payload.name.trim(),
        slug: payload.slug.trim(),
        ...(payload.image.trim() ? { image: payload.image.trim() } : {}),
      },
    });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Failed to save category.") };
  }
  revalidateStorefront();
  return { ok: true };
}

export async function updateCategoryAction(id: string, patch: CategoryPatch): Promise<ActionResult> {
  const body: Record<string, string> = {};
  if (patch.name !== undefined) {
    if (!patch.name.trim()) return { ok: false, error: "Name is required." };
    body.name = patch.name.trim();
  }
  if (patch.slug !== undefined) {
    if (!patch.slug.trim()) return { ok: false, error: "Slug is required." };
    body.slug = patch.slug.trim();
  }
  if (patch.image !== undefined) body.image = patch.image.trim();
  if (Object.keys(body).length === 0) return { ok: true }; // nothing changed

  try {
    await adminApi(`/admin-app/categories/${encodeURIComponent(id)}`, { method: "PATCH", body });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Failed to save category.") };
  }
  revalidateStorefront();
  return { ok: true };
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  try {
    await adminApi(`/admin-app/categories/${encodeURIComponent(id)}`, { method: "DELETE" });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Failed to delete category.") };
  }
  revalidateStorefront();
  return { ok: true };
}

/** "Featured" categories are the backend's header-navigation categories (max 3). */
export async function setFeaturedCategoriesAction(categoryIds: string[]): Promise<ActionResult> {
  if (categoryIds.length > 3) {
    return { ok: false, error: "Choose at most three featured categories." };
  }
  try {
    await adminApi("/admin-app/categories/header", { method: "PUT", body: { categoryIds: categoryIds.map(Number) } });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Failed to update featured categories.") };
  }
  revalidateStorefront();
  return { ok: true };
}
