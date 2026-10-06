/**
 * Uploaded images are stored in the database and served by this site at `/media/<folder>/<file>`.
 * Records keep the folder-relative path (e.g. `products/shirt_ab12.webp`); `mediaUrl` turns it into a browser URL.
 */

/** Values that are already displayable (external URLs, local art, previews) and need no prefix. */
export function isDirectImageSrc(value: string | null | undefined): boolean {
  return !!value && /^(https?:)?\/\/|^\/|^data:|^blob:/.test(value);
}

/** Browser URL for a stored media path ("" for an empty value). */
export function mediaUrl(value: string | null | undefined): string {
  if (!value) return "";
  if (isDirectImageSrc(value)) return value;
  return `/media/${value.replace(/^(?:public\/|media\/)+/, "")}`;
}

/** Normalises whatever the upload API returned (path, `/media/…` URL, legacy `public/…` path or full URL) to the stored form. */
export function toStoredPath(value: string): string {
  const afterMedia = value.split("/media/")[1];
  if (afterMedia) return afterMedia;
  const afterPublic = value.split("/public/")[1];
  if (afterPublic) return afterPublic;
  return value.replace(/^\/+/, "").replace(/^(?:public\/|media\/)+/, "");
}
