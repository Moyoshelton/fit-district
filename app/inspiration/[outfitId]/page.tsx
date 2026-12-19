import { redirect } from "next/navigation";
import InspirationDetailClient from "../../../components/InspirationDetailClient";
import { createClient } from "../../../lib/supabase/server";

export const instant = false;

export default async function InspirationDetailPage({ params }: { params: Promise<{ outfitId: string }> }) {
  const { outfitId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    const next = `/inspiration/${encodeURIComponent(outfitId)}`;
    redirect(`/login?mode=signup&next=${encodeURIComponent(next)}`);
  }

  return <InspirationDetailClient />;
}
