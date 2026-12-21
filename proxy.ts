import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "./lib/supabase/proxy";

const CANONICAL_HOST = "fitdistrict.synexistech.co.zw";

export async function proxy(request: NextRequest) {
  const hostname = request.nextUrl.hostname.toLowerCase();

  // Production traffic must always use the Synexis-owned public hostname.
  // Keep Vercel preview deployments accessible for review and QA.
  if (process.env.VERCEL_ENV === "production" && hostname.endsWith(".vercel.app")) {
    const canonicalUrl = request.nextUrl.clone();
    canonicalUrl.protocol = "https:";
    canonicalUrl.hostname = CANONICAL_HOST;
    canonicalUrl.port = "";
    return NextResponse.redirect(canonicalUrl, 308);
  }

  const response = await updateSession(request);
  const pathname = request.nextUrl.pathname;
  const privateRoutePrefixes = [
    "/login",
    "/seller",
    "/admin",
    "/account",
    "/creator",
    "/products",
    "/inspiration",
    "/checkout",
    "/orders",
    "/reset-password",
    "/auth",
  ];

  // These routes are authenticated or application workflows, not public search
  // landing pages. Keep them crawlable so crawlers can read this directive.
  if (privateRoutePrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }

  // API responses are not search landing pages.
  if (pathname.startsWith("/api/")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
