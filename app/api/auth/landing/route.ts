import { createClient } from "../../../../lib/supabase/server";

export async function GET() {
  const session = await createClient();
  const { data: { user }, error } = await session.auth.getUser();
  if (error || !user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  // Every authenticated role enters the same public marketplace.
  // Seller and administrator tools remain available through their own routes,
  // where their server-side APIs independently enforce authorization.
  return Response.json({ destination: "/" }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
