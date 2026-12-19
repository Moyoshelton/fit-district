"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { createClient } from "../../../lib/supabase/client";

type Outfit = {
  id: string;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  published_at: string | null;
  creator_profiles: { display_name: string; username: string; bio: string | null; status: string } | Array<{ display_name: string; username: string; bio: string | null; status: string }>;
};

type OutfitImage = { id: string; image_url: string; alt_text: string | null; display_order: number };

function InspirationDetailContent() {
  const params = useParams<{ outfitId: string }>();
  const outfitId = params.outfitId;
  const [outfit, setOutfit] = useState<Outfit | null>(null);
  const [images, setImages] = useState<OutfitImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const supabase = createClient();
        const { data, error: outfitError } = await supabase
          .from("outfits")
          .select("id,title,description,cover_image_url,published_at,creator_profiles!inner(display_name,username,bio,status)")
          .eq("id", outfitId)
          .eq("status", "published")
          .eq("creator_profiles.status", "approved")
          .maybeSingle();

        if (outfitError) throw outfitError;
        if (!data) {
          if (active) setOutfit(null);
          return;
        }

        const { data: imageRows, error: imageError } = await supabase
          .from("outfit_images")
          .select("id,image_url,alt_text,display_order")
          .eq("outfit_id", outfitId)
          .order("display_order", { ascending: true });

        // The cover image is sufficient for the public look page. If gallery-image
        // visibility is restricted by existing storage policies, keep the page usable.
        if (active) {
          setOutfit(data as Outfit);
          setImages(imageError ? [] : ((imageRows || []) as OutfitImage[]));
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "This look could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }
    if (outfitId) void load();
    return () => { active = false; };
  }, [outfitId]);

  const creator = useMemo(() => {
    if (!outfit) return null;
    return Array.isArray(outfit.creator_profiles) ? outfit.creator_profiles[0] : outfit.creator_profiles;
  }, [outfit]);

  const gallery = useMemo(() => {
    if (!outfit) return [];
    const candidates = [
      ...(outfit.cover_image_url ? [{ id: "cover", image_url: outfit.cover_image_url, alt_text: outfit.title, display_order: -1 }] : []),
      ...images,
    ];
    return candidates.filter((image, index, all) => all.findIndex((item) => item.image_url === image.image_url) === index);
  }, [outfit, images]);

  return (
    <main className="min-h-screen bg-white text-black">
      <div className="border-b border-neutral-200 px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link href="/" className="text-sm font-black tracking-[-0.06em]">FIT DISTRICT</Link>
          <Link href="/#discover" className="text-[10px] font-black uppercase tracking-[0.14em] underline underline-offset-4">Back to inspiration ↗</Link>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-14">
        <p className="text-[9px] font-black uppercase tracking-[0.22em] text-neutral-500">THE DISTRICT / STYLE JOURNAL</p>
        {loading ? (
          <p className="py-20 text-sm text-neutral-500">Loading this look...</p>
        ) : error ? (
          <div role="alert" className="mt-8 border border-neutral-200 p-6">
            <h1 className="text-2xl font-black uppercase">This look is unavailable.</h1>
            <p className="mt-2 text-sm text-neutral-600">{error}</p>
            <Link href="/#discover" className="mt-5 inline-flex bg-black px-5 py-3 text-[10px] font-black uppercase tracking-widest text-white">Explore inspiration</Link>
          </div>
        ) : !outfit ? (
          <div className="mt-8 border border-neutral-200 p-6">
            <h1 className="text-2xl font-black uppercase">Look not found.</h1>
            <p className="mt-2 text-sm text-neutral-600">This outfit may no longer be published.</p>
            <Link href="/#discover" className="mt-5 inline-flex bg-black px-5 py-3 text-[10px] font-black uppercase tracking-widest text-white">Back to inspiration</Link>
          </div>
        ) : (
          <>
            <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,.65fr)] lg:items-start">
              <div className="space-y-4">
                {gallery.length > 0 ? gallery.map((image, index) => (
                  <figure key={image.id} className="overflow-hidden bg-neutral-100">
                    <img src={image.image_url} alt={image.alt_text || outfit.title} className="block h-auto max-h-[1050px] w-full object-cover" loading={index === 0 ? "eager" : "lazy"} />
                  </figure>
                )) : (
                  <div className="grid min-h-[360px] place-items-center bg-neutral-100 p-8 text-center text-xs font-black uppercase tracking-widest text-neutral-400">No outfit photography available</div>
                )}
              </div>

              <aside className="lg:sticky lg:top-8">
                <p className="text-[9px] font-black uppercase tracking-[0.2em] text-neutral-500">OUTFIT FEATURE</p>
                <h1 className="mt-3 text-4xl font-black uppercase leading-[.9] tracking-[-0.075em] sm:text-5xl">{outfit.title}</h1>
                {outfit.description && <p className="mt-5 whitespace-pre-line text-sm leading-7 text-neutral-600">{outfit.description}</p>}

                {creator && (
                  <div className="mt-8 border-y border-neutral-200 py-5">
                    <p className="text-[9px] font-black uppercase tracking-[0.18em] text-neutral-500">THE CREATOR</p>
                    <p className="mt-2 text-lg font-black uppercase tracking-[-0.04em]">{creator.display_name}</p>
                    <p className="mt-1 text-[10px] font-semibold text-neutral-500">@{creator.username}</p>
                    {creator.bio && <p className="mt-3 text-xs leading-6 text-neutral-600">{creator.bio}</p>}
                  </div>
                )}

                <div className="mt-7 flex flex-col gap-3">
                  <Link href="/#shop" className="inline-flex min-h-12 items-center justify-center bg-black px-6 py-4 text-center text-[10px] font-black uppercase tracking-[0.14em] text-white transition hover:bg-neutral-800">Explore the marketplace ↗</Link>
                  <Link href="/#discover" className="inline-flex min-h-12 items-center justify-center border border-black px-6 py-4 text-center text-[10px] font-black uppercase tracking-[0.14em] text-black transition hover:bg-neutral-100">More inspiration</Link>
                </div>
              </aside>
            </div>
          </>
        )}
      </div>
    </main>
  );
}


export default function InspirationDetailPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-white px-4 py-16 text-sm text-neutral-500">Loading this look...</main>}>
      <InspirationDetailContent />
    </Suspense>
  );
}
