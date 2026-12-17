import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";

function safeRedirectPath(candidate: string | null, origin: string) {
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//") || candidate.includes("\\")) {
    return "/";
  }

  try {
    const destination = new URL(candidate, origin);
    if (destination.origin !== origin) return "/";
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return "/";
  }
}

function redirectWithoutCaching(path: string, origin: string) {
  const response = NextResponse.redirect(new URL(path, origin));
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeRedirectPath(url.searchParams.get("next"), url.origin);
  const isPasswordRecovery = next === "/reset-password" || next.startsWith("/reset-password?");

  if (!code) {
    return redirectWithoutCaching("/login?error=missing_auth_code", url.origin);
  }

  const supabase = await createClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return redirectWithoutCaching("/login?error=auth_callback_failed", url.origin);
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return redirectWithoutCaching("/login?error=auth_callback_failed", url.origin);
  }

  // Recovery callbacks must reach the password form immediately. A profile
  // upsert is unrelated to password recovery and can fail under profile RLS,
  // incorrectly sending a valid recovery session back to the sign-in page.
  if (!isPasswordRecovery) {
    const { error: profileError } = await supabase.from("profiles").upsert({
      id: user.id,
      full_name: user.user_metadata?.full_name || null,
      email: user.email || null,
    });

    if (profileError) {
      return redirectWithoutCaching("/login?error=profile_sync_failed", url.origin);
    }
  }

  return redirectWithoutCaching(next, url.origin);
}
