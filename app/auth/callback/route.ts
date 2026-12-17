import { NextResponse } from "next/server";
import { createAdminClient } from "../../../lib/supabase/admin";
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
  const requestedNext = url.searchParams.get("next");
  const next = safeRedirectPath(requestedNext, url.origin);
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

  // Explicit destinations (including password recovery) always win. For
  // invitation links without a "next" parameter, resolve the authenticated
  // account's role before choosing a landing page so invited administrators
  // do not fall through to the public storefront.
  if (requestedNext !== null) {
    return redirectWithoutCaching(next, url.origin);
  }

  if (!isPasswordRecovery) {
    try {
      const admin = createAdminClient();
      const { data: adminRecord, error: adminError } = await admin
        .from("platform_admins")
        .select("id")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .maybeSingle();

      if (adminError) {
        return redirectWithoutCaching("/login?error=account_access_lookup_failed", url.origin);
      }
      if (adminRecord) return redirectWithoutCaching("/admin", url.origin);
    } catch {
      return redirectWithoutCaching("/login?error=account_access_lookup_failed", url.origin);
    }

    const { data: memberships, error: membershipError } = await supabase
      .from("seller_members")
      .select("store_id")
      .eq("user_id", user.id)
      .limit(1);

    if (membershipError) {
      return redirectWithoutCaching("/login?error=account_access_lookup_failed", url.origin);
    }
    if (memberships?.length) return redirectWithoutCaching("/seller", url.origin);
  }

  return redirectWithoutCaching("/", url.origin);
}
