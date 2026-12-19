import { NextResponse, type NextRequest } from "next/server";
import { SESSION_HINT_COOKIE } from "@/lib/session-hint";

/** Pages that need a signed-in user (the page itself still re-checks, and the API enforces it). */
const SIGNED_IN_PREFIXES = ["/orders", "/profile", "/checkout", "/tickets/", "/trips/"];
const ADMIN_PREFIX = "/admin";

function matches(path: string, prefix: string): boolean {
  return prefix.endsWith("/") ? path.startsWith(prefix) : path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * Optimistic route guard: redirects before any page JS loads, using only the session-hint cookie
 * (see lib/session-hint.ts). It never replaces the gateway's JWT checks - a forged cookie only
 * gets someone an empty page whose API calls all fail with 401/403.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const role = request.cookies.get(SESSION_HINT_COOKIE)?.value;

  const needsAdmin = matches(pathname, ADMIN_PREFIX);
  const needsSignIn = needsAdmin || SIGNED_IN_PREFIXES.some((prefix) => matches(pathname, prefix));
  if (!needsSignIn) return NextResponse.next();

  if (!role) {
    const login = new URL("/login", request.url);
    login.searchParams.set("returnTo", pathname + search);
    return NextResponse.redirect(login);
  }
  if (needsAdmin && role !== "ADMIN") {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Pages only: skip Next internals and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|gif|ico)$).*)"],
};
