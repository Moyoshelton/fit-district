import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PASSWORD_CHANGE_PATH = "/account/change-password";
function safeNextPath(path: string) {
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") ? path : "/";
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabasePublishableKey) throw new Error("Supabase proxy environment variables are missing.");

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() { return request.cookies.getAll(); },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) return response;
  const pathname = request.nextUrl.pathname;
  if (pathname === PASSWORD_CHANGE_PATH || pathname.startsWith("/auth/")) return response;

  const { data: requirement, error: requirementError } = await supabase
    .from("user_password_change_requirements")
    .select("user_id")
    .maybeSingle();

  if (requirementError) {
    // Fail closed: protected requests cannot proceed when the mandatory
    // password-change requirement cannot be evaluated.
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Account security verification is temporarily unavailable." }, { status: 503 });
    }
    return new NextResponse("Account security verification is temporarily unavailable. Please retry.", {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  if (requirement) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Password change required before using this endpoint.", code: "PASSWORD_CHANGE_REQUIRED" }, { status: 403 });
    }
    const destination = new URL(PASSWORD_CHANGE_PATH, request.url);
    destination.searchParams.set("next", safeNextPath(pathname + request.nextUrl.search));
    const redirect = NextResponse.redirect(destination);
    response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
    return redirect;
  }
  return response;
}
