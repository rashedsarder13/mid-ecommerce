import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  REFRESH_COOKIE,
  RETRY_COOKIE,
  backendRefresh,
  clearSessionCookies,
  keeperLead,
  sessionCookieOptions,
  sessionState,
  writeSessionCookies,
} from "@/lib/server/session";

/**
 * POST — for <SessionKeeper />: refreshes when the access token is about to expire and reports
 * `expiresIn` / `lead` (seconds) so the page can schedule the next call without relying on its own
 * clock. Tabs call it one at a time (Web Locks), which keeps refresh-token rotation sequential.
 */
export async function POST() {
  const store = await cookies();
  const state = sessionState((name) => store.get(name)?.value);
  const lead = keeperLead(state.lifetime);

  // Still valid (or another tab just refreshed): nothing to do.
  if (state.secondsLeft > lead + 5) {
    return NextResponse.json({ ok: true, expiresIn: state.secondsLeft, lead });
  }

  const refresh = store.get(REFRESH_COOKIE)?.value;
  if (!refresh) {
    clearSessionCookies(store);
    return NextResponse.json({ ok: false, error: "Session expired." }, { status: 401 });
  }

  const result = await backendRefresh(refresh);
  if (!result.ok) {
    if (result.reason === "invalid") {
      clearSessionCookies(store);
      return NextResponse.json({ ok: false, error: "Session expired." }, { status: 401 });
    }
    return NextResponse.json({ ok: false, error: "The server is temporarily unavailable. Retrying shortly." }, { status: 503 });
  }

  const lifetime = writeSessionCookies(store, result.tokens);
  return NextResponse.json({ ok: true, expiresIn: lifetime, lead: keeperLead(lifetime) });
}

/** Only admin paths may be returned to. */
function safeNext(value: string | null): string {
  return value && value.startsWith("/admin") && !value.startsWith("//") ? value : "/admin";
}

/**
 * GET ?next=/admin/... — used when the API rejects the access token before we expected it to
 * expire (see adminApi): refresh once and go back to the page, or to the login page if that fails.
 */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  const store = await cookies();
  const toLogin = () => {
    const url = new URL("/admin/login", request.url);
    url.searchParams.set("from", next);
    return NextResponse.redirect(url);
  };

  const refresh = store.get(REFRESH_COOKIE)?.value;
  if (!refresh) {
    clearSessionCookies(store);
    return toLogin();
  }
  const result = await backendRefresh(refresh);
  if (!result.ok) {
    if (result.reason === "invalid") clearSessionCookies(store);
    return toLogin();
  }
  writeSessionCookies(store, result.tokens);
  store.set(RETRY_COOKIE, "1", sessionCookieOptions(20));
  return NextResponse.redirect(new URL(next, request.url));
}
