// HTTP plumbing shared by the visitor route handlers under src/app/api/chat/**.
// The visitor is an anonymous browser identified by the httpOnly `sutora_chat` cookie (random token; only its
// sha256 is stored). These endpoints do not go through the API dispatcher.
import { NextResponse, type NextRequest } from "next/server";
import { toApiError } from "@/server/http";
import { hashToken, isVisitorToken } from "@/server/chat/service";

export const CHAT_COOKIE = "sutora_chat";
const COOKIE_MAX_AGE = 90 * 24 * 60 * 60;
/** A chat body is at most a few KB; anything bigger is not a chat message. */
const MAX_BODY_BYTES = 16 * 1024;

const NO_STORE = { "Cache-Control": "no-store" };

export function reply(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export function setVisitorCookie(response: NextResponse, token: string): NextResponse {
  response.cookies.set(CHAT_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
  return response;
}

/** The visitor's cookie token (null when absent or malformed) and its stored hash. */
export function visitorToken(request: NextRequest): { token: string; hash: string } | null {
  const token = request.cookies.get(CHAT_COOKIE)?.value;
  return isVisitorToken(token) ? { token, hash: hashToken(token) } : null;
}

/** A write must come from this site: the Origin header's host has to be ours. */
export function isSameOrigin(request: NextRequest): boolean {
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

/** `{ message }` for a thrown error; unexpected (5xx) errors are logged and their details never leave the server. */
export function failure(err: unknown, label: string): NextResponse {
  const apiError = toApiError(err);
  if (apiError.status >= 500) console.error(`[chat] ${label} -> ${apiError.status}`, err);
  return reply({ message: apiError.message }, apiError.status);
}

/** Parses a small JSON object body. Returns a ready error response instead when the request is not acceptable. */
export async function readJsonBody(request: NextRequest): Promise<Record<string, unknown> | NextResponse> {
  if (!isSameOrigin(request)) return reply({ message: "Cross-site request blocked." }, 403);
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return reply({ message: "That message is too large." }, 413);
  let text: string;
  try {
    text = await request.text();
  } catch {
    return reply({ message: "Invalid request body." }, 400);
  }
  if (text.length > MAX_BODY_BYTES) return reply({ message: "That message is too large." }, 413);
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // fall through
  }
  return reply({ message: "Invalid request body." }, 400);
}
