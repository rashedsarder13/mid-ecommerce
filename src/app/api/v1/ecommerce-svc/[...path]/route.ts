import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { ACCESS_COOKIE } from "@/lib/server/session";
import { clientIp } from "@/server/chat/service";
import { dispatch, type DispatchRequest } from "@/server/router";

// The public REST face of the in-process API: the same routes the storefront calls directly, exposed over
// HTTP at /api/v1/ecommerce-svc/... for external clients (mobile app, integrations).
export const dynamic = "force-dynamic";

type Method = NonNullable<DispatchRequest["method"]>;
type Context = { params: Promise<{ path: string[] }> };

/** Writes that do not touch storefront data must not flush its cache (e.g. token refreshes). */
const NO_REVALIDATE_PREFIXES = ["/public/auth/", "/public/chat", "/admin-app/chat"];

const json = (status: number, message: string) =>
  NextResponse.json({ message }, { status, headers: { "Cache-Control": "no-store" } });

function bearerToken(request: NextRequest): string | null {
  const header = request.headers.get("authorization");
  const match = header && /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : null;
}

/** A cookie-authenticated write must come from this site: the Origin header's host has to be ours. */
function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const hosts = [request.headers.get("host"), request.headers.get("x-forwarded-host"), request.nextUrl.host];
  return hosts.some((host) => host && host.toLowerCase() === originHost.toLowerCase());
}

async function handle(method: Method, request: NextRequest, ctx: Context): Promise<NextResponse> {
  const { path: segments } = await ctx.params;
  const path = `/${segments.map(encodeURIComponent).join("/")}`;

  let token = bearerToken(request);
  if (!token) {
    token = request.cookies.get(ACCESS_COOKIE)?.value ?? null;
    if (token && method !== "GET" && !isSameOrigin(request)) return json(403, "Cross-site request blocked.");
  }

  const query = Object.fromEntries(request.nextUrl.searchParams); // repeated keys: the last value wins
  let body: unknown;
  let formData: FormData | null = null;
  if (method !== "GET") {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      try {
        formData = await request.formData();
      } catch {
        return json(400, "Invalid form data.");
      }
    } else {
      const text = await request.text();
      if (text.trim()) {
        try {
          body = JSON.parse(text);
        } catch {
          return json(400, "Invalid JSON body.");
        }
      }
    }
  }

  const result = await dispatch({ method, path, query, body, formData, token, ip: clientIp(request.headers) ?? undefined });
  if (method !== "GET" && result.status < 400 && !NO_REVALIDATE_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    revalidateTag("storefront", { expire: 0 });
  }
  return NextResponse.json(result.json, { status: result.status, headers: { "Cache-Control": "no-store" } });
}

export const GET = (request: NextRequest, ctx: Context) => handle("GET", request, ctx);
export const POST = (request: NextRequest, ctx: Context) => handle("POST", request, ctx);
export const PUT = (request: NextRequest, ctx: Context) => handle("PUT", request, ctx);
export const PATCH = (request: NextRequest, ctx: Context) => handle("PATCH", request, ctx);
export const DELETE = (request: NextRequest, ctx: Context) => handle("DELETE", request, ctx);
