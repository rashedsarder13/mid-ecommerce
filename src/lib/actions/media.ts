"use server";

import { adminApi, actionError } from "@/lib/server/api";
import { toStoredPath } from "@/lib/media";

export type UploadResult = { ok: true; url: string } | { ok: false; error: string };

const MAX_BYTES = 10 * 1024 * 1024;
// Folders the media API accepts (files are served back at `/media/<folder>/<file>`).
const FOLDERS = ["categories", "brands", "products", "slides", "settings"];

/**
 * Upload an image through the media API (`POST /admin-app/media`, stored in the database and served at `/media/<folder>/<file>`).
 * Resolves with the folder-relative path (e.g. `settings/logo_840ef42.png`) to store on the record;
 * pass `previous_path` to have the API delete the image being replaced.
 */
export async function uploadImageAction(formData: FormData): Promise<UploadResult> {
  const file = formData.get("file");
  const folder = String(formData.get("folder") ?? "");
  const previousPath = String(formData.get("previousPath") ?? "");
  if (!FOLDERS.includes(folder)) return { ok: false, error: "Unknown upload folder." };
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose an image to upload." };
  if (!file.type.startsWith("image/")) return { ok: false, error: "Only image files can be uploaded." };
  if (file.size > MAX_BYTES) return { ok: false, error: "Image must be 10 MB or smaller." };

  const body = new FormData();
  body.append("file", file);
  try {
    const { data } = await adminApi<{ path?: string; url?: string }>("/admin-app/media", {
      method: "POST",
      query: {
        folder_name: folder,
        // Only paths this app stored (relative, no scheme) are handed back for deletion.
        previous_path: previousPath && !/^(https?:)?\/\/|^\//.test(previousPath) ? previousPath : undefined,
      },
      formData: body,
    });
    const stored = data.path ?? data.url;
    if (!stored) return { ok: false, error: "Upload succeeded but the server returned no file path." };
    return { ok: true, url: toStoredPath(stored) };
  } catch (err) {
    return { ok: false, error: actionError(err, "Upload failed.") };
  }
}
