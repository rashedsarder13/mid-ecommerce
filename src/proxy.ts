import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  ADMIN_PATH_HEADER,
  REFRESH_COOKIE,
  backendRefresh,
  clearSessionCookies,
  proxyMargin,
  sessionState,
  writeSessionCookies,
} from "@/lib/server/session";

function redirectToLogin(request: NextRequest) {
  const loginUrl = new URL("/admin/login", request.url);
  loginUrl.searchParams.set("from", request.nextUrl.pathname);
  const response = NextResponse.redirect(loginUrl);
  clearSessionCookies(response.cookies);
  return response;
}

/** Continue to the page, with the request's (possibly refreshed) cookies and its path visible to server code. */
function pass(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(ADMIN_PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

/**
 * Router fetches (prefetches, client navigations, router.refresh): several run at once and the browser may
 * abort them, so they must never rotate tokens. Next strips its own RSC/prefetch headers before the proxy
 * runs, so they are recognised by the browser's Sec-Fetch-Dest ("empty" for fetch(), "document" for page
 * loads). Server Actions are fetches too, but they are single user actions and carry a Next-Action header.
 */
function isRouterFetch(request: NextRequest) {
  return request.headers.get("sec-fetch-dest") === "empty" && !request.headers.has("next-action");
}

// A non-RSC response makes Next drop a prefetch (retried later) and turn a navigation into a full page
// load, which then refreshes the session once through the document request below.
const skipRouterFetch = () => new NextResponse(null, { status: 204 });

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // The login page is always reachable; /admin/session refreshes the session itself.
  if (pathname === "/admin/login" || pathname === "/admin/session") {
    return NextResponse.next();
  }

  const state = sessionState((name) => request.cookies.get(name)?.value);
  if (state.secondsLeft > proxyMargin(state.lifetime)) {
    return pass(request);
  }

  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refresh) {
    // A prefetch that ends in a redirect would be cached and replayed on click; skip it instead.
    return isRouterFetch(request) ? skipRouterFetch() : redirectToLogin(request);
  }
  if (isRouterFetch(request)) return skipRouterFetch();

  // Page load or Server Action with an expired access token: trade the refresh token for a new pair.
  const result = await backendRefresh(refresh);
  if (!result.ok) {
    // Only a rejected refresh token ends the session. If the database is unreachable, keep the cookies so the
    // next request can try again; the page itself shows the error.
    return result.reason === "invalid" ? redirectToLogin(request) : pass(request);
  }

  // Make the new tokens visible to this same request's server components/actions...
  request.cookies.set(ACCESS_COOKIE, result.tokens.accessToken);
  request.cookies.set(REFRESH_COOKIE, result.tokens.refreshToken);
  const response = pass(request);
  // ...and persist them in the browser for later requests.
  writeSessionCookies(response.cookies, result.tokens);
  return response;
}

export const config = {
  matcher: ["/admin/:path*"],
};
