import { NextResponse, type NextRequest } from "next/server";
import { RESIDENT_COOKIE, STAFF_COOKIE, verifyToken } from "@/lib/auth/token";

// First gate only: checks the signed session cookie and redirects to the matching login
// with a validated ?next=. Layouts, pages, routes and actions check again on the server.

const PORTAL_LOGIN = "/resident-portal/login";
const ADMIN_LOGIN = "/admin/login";

function redirectToLogin(request: NextRequest, login: string) {
  const url = new URL(login, request.url);
  url.search = "";
  url.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const secret = process.env.SESSION_SECRET ?? "";

  if (pathname.startsWith("/admin")) {
    if (pathname === ADMIN_LOGIN || pathname.startsWith(`${ADMIN_LOGIN}/`)) return NextResponse.next();
    const ok = secret.length >= 32 && (await verifyToken(request.cookies.get(STAFF_COOKIE)?.value, secret, "staff"));
    return ok ? NextResponse.next() : redirectToLogin(request, ADMIN_LOGIN);
  }

  const ok = secret.length >= 32 && (await verifyToken(request.cookies.get(RESIDENT_COOKIE)?.value, secret, "resident"));
  return ok ? NextResponse.next() : redirectToLogin(request, PORTAL_LOGIN);
}

// /api/stripe/webhook is not matched: Stripe authenticates with its signature header.
export const config = {
  matcher: ["/resident-portal/dashboard/:path*", "/admin/:path*", "/admin"],
};
