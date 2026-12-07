import { NextResponse, type NextRequest } from "next/server";
import { AUTH_BYPASS } from "@/lib/auth/bypass";

const SESSION_COOKIE_NAME = "jg_session";
const LOGIN_PATH = "/resident-portal/login";
const PUBLIC_API_PREFIXES = ["/api/stripe/webhook"];

export function proxy(request: NextRequest) {
  if (
    PUBLIC_API_PREFIXES.some((prefix) =>
      request.nextUrl.pathname.startsWith(prefix)
    )
  ) {
    return NextResponse.next();
  }

  const hasSessionCookie = request.cookies.has(SESSION_COOKIE_NAME);
  if (hasSessionCookie || AUTH_BYPASS) {
    return NextResponse.next();
  }

  const loginUrl = new URL(LOGIN_PATH, request.url);
  const requestedPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  loginUrl.searchParams.set("next", requestedPath);
  return NextResponse.redirect(loginUrl);
}

// Note: /api/stripe/webhook is intentionally excluded from the matcher because
// Stripe webhooks authenticate via stripe-signature rather than a resident cookie.
export const config = {
  matcher: ["/resident-portal/dashboard/:path*"],
};
