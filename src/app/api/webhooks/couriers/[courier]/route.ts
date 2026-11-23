import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { handleCourierWebhook } from "@/server/shipping/webhooks";

// Courier status callbacks: register https://<your-domain>/api/webhooks/couriers/<steadfast|pathao|redx> in the
// courier's merchant panel. Authentication per courier is described in src/server/shipping/webhooks.ts.
export const dynamic = "force-dynamic";

const MAX_BODY = 64 * 1024;

export async function POST(request: NextRequest, ctx: RouteContext<"/api/webhooks/couriers/[courier]">) {
  const { courier } = await ctx.params;
  const raw = await request.text();
  if (raw.length > MAX_BODY) return NextResponse.json({ status: "error", message: "Payload too large." }, { status: 413 });
  let body: unknown = null;
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const result = await handleCourierWebhook(courier, { headers: request.headers, query: request.nextUrl.searchParams, body });
    // A delivered or returned parcel can move stock and order status: refresh the storefront cache.
    if (result.changed) revalidateTag("storefront", { expire: 0 });
    return NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store", ...result.headers } });
  } catch (err) {
    console.error(`[webhook] ${courier} failed`, err);
    return NextResponse.json({ status: "error", message: "Something went wrong." }, { status: 500 });
  }
}
