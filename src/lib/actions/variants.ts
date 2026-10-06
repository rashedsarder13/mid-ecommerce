"use server";

import { adminApi, actionError } from "@/lib/server/api";
import { ActionResult } from "@/lib/actions/products";
import { revalidateStorefront } from "@/lib/actions/revalidate";

function fail(err: unknown, fallback: string): ActionResult {
  return { ok: false, error: actionError(err, fallback) };
}

export async function createAttributeAction(name: string): Promise<ActionResult> {
  if (!name.trim()) return { ok: false, error: "Enter a name, e.g. Colour or Size." };
  try {
    await adminApi("/admin-app/attributes", { method: "POST", body: { name: name.trim() } });
  } catch (err) {
    return fail(err, "Failed to create the option.");
  }
  revalidateStorefront();
  return { ok: true };
}

export async function renameAttributeAction(id: string, name: string): Promise<ActionResult> {
  if (!name.trim()) return { ok: false, error: "Enter a name." };
  try {
    await adminApi(`/admin-app/attributes/${encodeURIComponent(id)}`, { method: "PATCH", body: { name: name.trim() } });
  } catch (err) {
    return fail(err, "Failed to rename the option.");
  }
  revalidateStorefront();
  return { ok: true };
}

export async function deleteAttributeAction(id: string): Promise<ActionResult> {
  try {
    await adminApi(`/admin-app/attributes/${encodeURIComponent(id)}`, { method: "DELETE" });
  } catch (err) {
    return fail(err, "Failed to delete the option.");
  }
  revalidateStorefront();
  return { ok: true };
}

export async function addAttributeValueAction(attributeId: string, value: string): Promise<ActionResult> {
  if (!value.trim()) return { ok: false, error: "Enter a value, e.g. Ruby Red or XL." };
  try {
    await adminApi("/admin-app/attribute-values", { method: "POST", body: { attributeId, value: value.trim() } });
  } catch (err) {
    return fail(err, "Failed to add the value.");
  }
  revalidateStorefront();
  return { ok: true };
}

export async function deleteAttributeValueAction(id: string): Promise<ActionResult> {
  try {
    await adminApi(`/admin-app/attribute-values/${encodeURIComponent(id)}`, { method: "DELETE" });
  } catch (err) {
    return fail(err, "Failed to delete the value.");
  }
  revalidateStorefront();
  return { ok: true };
}
