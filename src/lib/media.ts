/**
 * The backend keeps uploaded files in its public directory (`public/<folder>/<file>`) and serves
 * them at `<base>/public/<path>`. Records store the folder-relative path (e.g. `products/shirt_ab12.webp`).
 */

// Files are served from the API host's origin (https://host/public/...), i.e. NEXT_PUBLIC_API_BASE_URL without its /api path.
function mediaBase(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_BASE_URL ?? "").origin;
  } catch {
    return "";
  }
}

/** Values that are already displayable (external URLs, local art, previews) and need no base URL. */
export function isDirectImageSrc(value: string | null | undefined): boolean {
  return !!value && /^(https?:)?\/\/|^\/|^data:|^blob:/.test(value);
}

/** Browser URL for a stored media path. */
export function mediaUrl(value: string | null | undefined): string {
  if (!value) return "";
  if (isDirectImageSrc(value)) return value;
  return `${mediaBase()}/public/${value.replace(/^public\//, "")}`;
}

/** Normalises whatever the upload API returned (path, `public/…` path or full URL) to the stored form. */
export function toStoredPath(value: string): string {
  const afterPublic = value.split("/public/")[1];
  if (afterPublic) return afterPublic;
  return value.replace(/^\/+/, "").replace(/^public\//, "");
}
