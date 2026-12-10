import { NextResponse } from "next/server";
import { createAdminClient } from "../../../../lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");

  if (!secret || authorization !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("release_expired_checkout_reservations");

    if (error || typeof data !== "number") {
      return NextResponse.json(
        { error: "Unable to release expired checkout reservations." },
        { status: 503 },
      );
    }

    return NextResponse.json({ releasedCheckouts: data });
  } catch {
    return NextResponse.json({ error: "Reservation cleanup is unavailable." }, { status: 503 });
  }
}
