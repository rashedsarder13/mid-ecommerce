// Image upload (POST /admin-app/media) and the read side used by src/app/media/[...path]/route.ts.
// Files live in the `media` table (bytea). Only raster images are accepted: the declared MIME type AND the file's
// magic bytes must agree, and SVG (which can carry script) is refused.
import { randomBytes } from "node:crypto";
import { db } from "@/server/db";
import { ApiError, pgErrorCode, slugify, type Route } from "@/server/http";

export const MEDIA_FOLDERS = ["categories", "brands", "products", "slides", "settings"] as const;
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

/** A served/stored media path: `<folder>/<file>`. */
const MEDIA_PATH_RE = /^[a-z]+\/[A-Za-z0-9._-]+$/;

type ImageKind = { mime: string; ext: string };

const IMAGE_KINDS = {
  png: { mime: "image/png", ext: "png" },
  jpeg: { mime: "image/jpeg", ext: "jpg" },
  webp: { mime: "image/webp", ext: "webp" },
  gif: { mime: "image/gif", ext: "gif" },
  avif: { mime: "image/avif", ext: "avif" },
} satisfies Record<string, ImageKind>;

const UNSUPPORTED = "Only PNG, JPEG, WebP, GIF and AVIF images can be uploaded.";
const SVG_REFUSED = "SVG images are not allowed. Upload a PNG, JPEG, WebP, GIF or AVIF image.";

const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));

/** Identifies the image format from the file's leading bytes; null when it is none of the accepted ones. */
function sniffImage(bytes: Uint8Array): ImageKind | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(bytes, 1, 4) === "PNG" && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return IMAGE_KINDS.png;
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return IMAGE_KINDS.jpeg;
  if (bytes.length >= 6 && (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a")) return IMAGE_KINDS.gif;
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return IMAGE_KINDS.webp;
  if (bytes.length >= 12 && ascii(bytes, 4, 8) === "ftyp") {
    // ISO base media file: the major brand (and, for older files, a compatible brand) says AVIF.
    const brands = [ascii(bytes, 8, 12)];
    for (let i = 16; i + 4 <= Math.min(bytes.length, 64); i += 4) brands.push(ascii(bytes, i, i + 4));
    if (brands.includes("avif") || brands.includes("avis")) return IMAGE_KINDS.avif;
  }
  return null;
}

/** Looks like SVG/XML text (so the error can say SVG is not allowed rather than "not an image"). */
function looksLikeSvg(bytes: Uint8Array, declared: string): boolean {
  if (declared === "image/svg+xml") return true;
  const head = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart().toLowerCase();
  return head.startsWith("<svg") || head.startsWith("<?xml") || head.includes("<svg");
}

const normalizeMime = (mime: string) => {
  const base = mime.split(";")[0].trim().toLowerCase();
  return base === "image/jpg" || base === "image/pjpeg" ? "image/jpeg" : base;
};

function isFile(value: unknown): value is File {
  return typeof value === "object" && value !== null && typeof (value as Blob).arrayBuffer === "function" && typeof (value as Blob).size === "number";
}

/** The file name without its extension, reduced to a short lowercase slug. */
function safeBase(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]*$/, "");
  return slugify(withoutExt).slice(0, 40).replace(/-+$/, "") || "image";
}

/** True when `previous` is one of our own relative paths (not an absolute URL, not a static `/public` asset). */
function isRelativeMediaPath(previous: string): boolean {
  return !/^(https?:)?\/\/|^\//.test(previous) && MEDIA_PATH_RE.test(previous);
}

async function insertMedia(path: string, folder: string, originalName: string, kind: ImageKind, data: Buffer): Promise<void> {
  await db.query("INSERT INTO media (path, folder, original_name, content_type, size, data) VALUES ($1, $2, $3, $4, $5, $6)", [
    path,
    folder,
    originalName.slice(0, 255) || null,
    kind.mime,
    data.length,
    data,
  ]);
}

export type MediaFile = { contentType: string; size: number; data: Buffer | null };

/**
 * Looks a stored file up by its `<folder>/<file>` path; null when the path is malformed or missing.
 * `withData: false` skips the bytes (HEAD requests).
 */
export async function readMedia(path: string, withData = true): Promise<MediaFile | null> {
  if (!MEDIA_PATH_RE.test(path)) return null;
  const rows = await db.query<{ contentType: string; size: number; data?: Buffer }>(
    `SELECT content_type AS "contentType", size${withData ? ", data" : ""} FROM media WHERE path = $1`,
    [path]
  );
  const row = rows[0];
  if (!row) return null;
  return { contentType: row.contentType, size: row.size, data: withData && row.data ? Buffer.from(row.data) : null };
}

export const routes: Route[] = [
  {
    method: "POST",
    pattern: "/admin-app/media",
    auth: "admin",
    async handler(ctx) {
      const folder = ctx.query.folder_name ?? "";
      if (!(MEDIA_FOLDERS as readonly string[]).includes(folder)) {
        throw new ApiError(`Unknown upload folder. Use one of: ${MEDIA_FOLDERS.join(", ")}.`, 400);
      }
      const file = ctx.formData?.get("file");
      if (!isFile(file) || file.size === 0) throw new ApiError("Choose an image to upload.", 400);
      if (file.size > MAX_MEDIA_BYTES) throw new ApiError("Image must be 10 MB or smaller.", 413);

      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length > MAX_MEDIA_BYTES) throw new ApiError("Image must be 10 MB or smaller.", 413);

      const declared = normalizeMime(file.type ?? "");
      const sniffed = sniffImage(bytes);
      if (declared === "image/svg+xml") throw new ApiError(SVG_REFUSED, 400);
      if (!sniffed) {
        if (looksLikeSvg(bytes, declared)) throw new ApiError(SVG_REFUSED, 400);
        throw new ApiError(declared.startsWith("image/") ? "This file is not a valid image." : UNSUPPORTED, 400);
      }
      if (!Object.values(IMAGE_KINDS).some((k) => k.mime === declared)) throw new ApiError(UNSUPPORTED, 400);
      if (declared !== sniffed.mime) throw new ApiError("The file contents do not match its image type.", 400);

      const data = Buffer.from(bytes);
      const base = safeBase(file.name ?? "");
      let path = "";
      for (let attempt = 0; ; attempt++) {
        path = `${folder}/${base}_${randomBytes(4).toString("hex")}.${sniffed.ext}`;
        try {
          await insertMedia(path, folder, file.name ?? "", sniffed, data);
          break;
        } catch (err) {
          if (pgErrorCode(err) !== "23505" || attempt >= 2) throw err; // a (very unlikely) path collision: draw another suffix
        }
      }

      // The new file is saved first, so a failed upload never costs the image being replaced.
      const previous = (ctx.query.previous_path ?? "").trim();
      if (previous && previous !== path && isRelativeMediaPath(previous)) {
        await db.query("DELETE FROM media WHERE path = $1", [previous]);
      }
      return { status: 201, data: { path, url: `/media/${path}` }, message: "Image uploaded." };
    },
  },
];
