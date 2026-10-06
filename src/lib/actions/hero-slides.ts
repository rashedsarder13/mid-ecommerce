"use server";

import { adminApi, actionError } from "@/lib/server/api";
import { revalidateStorefront } from "@/lib/actions/revalidate";
import { ActionResult } from "@/lib/actions/products";
import { BackendSetting } from "@/lib/server/mappers";

/** The backend keeps hero slides as an ordered `sliders` array (image + link) on the store settings. */
export type HeroSlideFormPayload = {
  id?: string; // index in the sliders array
  image: string;
  link: string;
  order: number; // 1-based position
};

type Slider = { image: string; url?: string };

async function loadSliders(): Promise<Slider[]> {
  const { data } = await adminApi<BackendSetting | null>("/admin-app/settings");
  return (data?.sliders ?? []).map((s) => ({ image: s.image, ...(s.url ? { url: s.url } : {}) }));
}

async function saveSliders(sliders: Slider[]): Promise<ActionResult> {
  try {
    await adminApi("/admin-app/settings", { method: "PATCH", body: { sliders } });
  } catch (err) {
    return { ok: false, error: actionError(err, "Failed to save slides.") };
  }
  revalidateStorefront();
  return { ok: true };
}

export async function saveHeroSlideAction(payload: HeroSlideFormPayload): Promise<ActionResult> {
  if (!payload.image.trim()) {
    return { ok: false, error: "An image is required." };
  }
  const sliders = await loadSliders();
  const slide: Slider = { image: payload.image.trim(), ...(payload.link.trim() ? { url: payload.link.trim() } : {}) };

  if (payload.id !== undefined) {
    const idx = Number(payload.id);
    if (!Number.isInteger(idx) || idx < 0 || idx >= sliders.length) return { ok: false, error: "Slide not found." };
    sliders.splice(idx, 1);
  }
  const position = Math.min(Math.max(Math.floor(payload.order) || sliders.length + 1, 1), sliders.length + 1);
  sliders.splice(position - 1, 0, slide);
  return saveSliders(sliders);
}

export async function deleteHeroSlideAction(id: string): Promise<ActionResult> {
  const sliders = await loadSliders();
  const idx = Number(id);
  if (!Number.isInteger(idx) || idx < 0 || idx >= sliders.length) return { ok: false, error: "Slide not found." };
  sliders.splice(idx, 1);
  return saveSliders(sliders);
}
