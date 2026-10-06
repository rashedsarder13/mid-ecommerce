import { readMedia } from "@/server/modules/media";

// Serves uploaded images (and the seeded demo art) stored in the `media` table at /media/<folder>/<file>.
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ path: string[] }> };

const NOT_FOUND = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** Stored files never change under the same path (uploads get a random suffix), so they cache for a year. */
const fileHeaders = (contentType: string, size: number): HeadersInit => ({
  "Content-Type": contentType,
  "Content-Length": String(size),
  "Cache-Control": "public, max-age=31536000, immutable",
  "X-Content-Type-Options": "nosniff",
  // Seeded art can be SVG: no script, no framing/navigation features, even if someone opens the file directly.
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
});

async function serve(ctx: Context, withBody: boolean): Promise<Response> {
  const { path: segments } = await ctx.params;
  const file = await readMedia(segments.join("/"), withBody);
  if (!file) return NOT_FOUND();
  if (!withBody || !file.data) return new Response(null, { status: 200, headers: fileHeaders(file.contentType, file.size) });
  return new Response(new Uint8Array(file.data), { status: 200, headers: fileHeaders(file.contentType, file.data.length) });
}

export const GET = (_request: Request, ctx: Context) => serve(ctx, true);
export const HEAD = (_request: Request, ctx: Context) => serve(ctx, false);
