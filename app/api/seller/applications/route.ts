import { createAdminClient } from "../../../../lib/supabase/admin";
import { createClient } from "../../../../lib/supabase/server";

type ApplicationInput = {
  businessName?: unknown;
  description?: unknown;
  phone?: unknown;
};

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return Response.json({ error: "Sign in before submitting a seller application." }, { status: 401 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 8_192) {
    return Response.json({ error: "Application details are too large." }, { status: 413 });
  }

  let input: ApplicationInput;
  try {
    const raw = await request.text();
    if (raw.length > 8_192) {
      return Response.json({ error: "Application details are too large." }, { status: 413 });
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return Response.json({ error: "A JSON object is required." }, { status: 400 });
    }
    input = parsed as ApplicationInput;
  } catch {
    return Response.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  const businessName = typeof input.businessName === "string" ? input.businessName.trim() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";

  if (businessName.length < 2 || businessName.length > 120) {
    return Response.json({ error: "Store name must be between 2 and 120 characters." }, { status: 400 });
  }
  if (description.length < 20 || description.length > 2_000) {
    return Response.json({ error: "Tell us what you sell in 20 to 2,000 characters." }, { status: 400 });
  }
  if (phone.length < 7 || phone.length > 32) {
    return Response.json({ error: "Enter a valid contact number." }, { status: 400 });
  }

  // seller_applications.user_id references profiles.id. Some existing Auth
  // accounts predate profile creation, so safely create the missing profile
  // from the already-verified session identity before inserting the application.
  try {
    const admin = createAdminClient();
    const profile = {
      id: user.id,
      ...(typeof user.user_metadata?.full_name === "string"
        ? { full_name: user.user_metadata.full_name }
        : {}),
      ...(user.email ? { email: user.email } : {}),
    };
    const { error: profileError } = await admin
      .from("profiles")
      .upsert(profile, { onConflict: "id", ignoreDuplicates: true });

    if (profileError) {
      console.error("seller_application_profile_bootstrap_failed", {
        code: profileError.code ?? "unknown",
      });
      return Response.json({ error: "We could not prepare your account for seller applications. Please try again or contact the FIT DISTRICT team." }, { status: 503 });
    }
  } catch {
    console.error("seller_application_profile_bootstrap_unavailable");
    return Response.json({ error: "Seller applications are temporarily unavailable. Please try again shortly." }, { status: 503 });
  }

  const { error } = await supabase.from("seller_applications").insert({
    user_id: user.id,
    business_name: businessName,
    description,
    contact_email: user.email ?? null,
    contact_phone: phone,
  });

  if (error?.code === "23505") {
    return Response.json({
      error: "You already have an active seller application. Check its status or contact the FIT DISTRICT team if you need help.",
    }, { status: 409 });
  }

  if (error) {
    console.error("seller_application_insert_failed", {
      code: error.code ?? "unknown",
    });
    return Response.json({ error: "Your application could not be submitted. Please try again or contact the FIT DISTRICT team." }, { status: 500 });
  }

  return Response.json({ submitted: true, message: "Application submitted. FIT DISTRICT will review your store before it can go live." }, { status: 201 });
}
