import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { syncOpenShipments } from "@/server/shipping/service";

// Scheduled courier status sync, a safety net for missed webhooks. Call it with
// `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends exactly that when CRON_SECRET is set).
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  const given = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]?.trim();
  if (!secret || !given) return false;
  return timingSafeEqual(createHash("sha256").update(given).digest(), createHash("sha256").update(secret).digest());
}

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET?.trim()) return NextResponse.json({ message: "CRON_SECRET is not set." }, { status: 503 });
  if (!authorized(request)) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const result = await syncOpenShipments(40);
  if (result.updated > 0) revalidateTag("storefront", { expire: 0 });
  return NextResponse.json({ data: result }, { headers: { "Cache-Control": "no-store" } });
}
