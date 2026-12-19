import { createClient } from "../../../../lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return Response.json({ authenticated: false, seller: false }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  // Read-only membership lookup. Seller Studio enforces access independently.
  const { data, error } = await supabase
    .from("seller_members")
    .select("store_id")
    .eq("user_id", user.id)
    .limit(1);

  return Response.json({ authenticated: true, seller: !error && (data?.length ?? 0) > 0 }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
