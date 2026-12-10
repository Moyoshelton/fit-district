"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";

export default function CreatorPage() {
  const supabase=createClient();
  const [user,setUser]=useState<any>(null);
  const [profile,setProfile]=useState<any>(null);
  const [displayName,setDisplayName]=useState("");
  const [username,setUsername]=useState("");
  const [bio,setBio]=useState("");
  const [instagram,setInstagram]=useState("");
  const [tiktok,setTiktok]=useState("");
  const [title,setTitle]=useState("");
  const [description,setDescription]=useState("");
  const [photo,setPhoto]=useState<File|null>(null);
  const [outfits,setOutfits]=useState<any[]>([]);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);

  async function load(){
    const {data:{user}}=await supabase.auth.getUser();
    if(!user){window.location.href="/login?next=/creator";return;}
    setUser(user);
    const {data}=await supabase.from("creator_profiles").select("*").eq("user_id",user.id).maybeSingle();
    setProfile(data);
    if(data){
      const {data:looks}=await supabase.from("outfits").select("id,title,description,status,cover_image_url,created_at").eq("creator_id",data.id).order("created_at",{ascending:false});
      setOutfits(looks||[]);
    }
  }
  useEffect(()=>{void load();},[]);

  async function apply(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();if(!user)return;setBusy(true);setMessage("");
    const {error}=await supabase.from("creator_profiles").insert({
      user_id:user.id,display_name:displayName.trim(),username:username.trim().toLowerCase(),
      bio:bio.trim(),instagram_url:instagram.trim()||null,tiktok_url:tiktok.trim()||null,
      status:"pending",commission_rate_bps:0
    });
    setBusy(false);
    if(error){setMessage(error.message);return;}
    setMessage("Creator application submitted. Your profile must be approved before outfits can be published.");
    await load();
  }

  async function createLook(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();if(!profile||!user)return;setBusy(true);setMessage("");
    try{
      let imageUrl:string|null=null;
      if(photo){
        const ext=photo.name.split(".").pop()?.toLowerCase()||"jpg";
        const path=`${user.id}/looks/${Date.now()}-${crypto.randomUUID()}.${ext}`;
        const upload=await supabase.storage.from("seller-media").upload(path,photo,{contentType:photo.type});
        if(upload.error)throw upload.error;
        imageUrl=supabase.storage.from("seller-media").getPublicUrl(path).data.publicUrl;
      }
      const created=await supabase.from("outfits").insert({
        creator_id:profile.id,title:title.trim(),description:description.trim(),status:"draft",cover_image_url:imageUrl
      }).select("id").single();
      if(created.error)throw created.error;
      if(imageUrl){
        const image=await supabase.from("outfit_images").insert({outfit_id:created.data.id,image_url:imageUrl,alt_text:title,display_order:0});
        if(image.error)throw image.error;
      }
      setTitle("");setDescription("");setPhoto(null);setMessage("Look saved as a draft for review.");
      await load();
    }catch(error){setMessage(error instanceof Error?error.message:"Could not save look.");}
    finally{setBusy(false);}
  }

  return <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black"><div className="mx-auto max-w-4xl">
    <div className="flex items-center justify-between"><Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link><Link href="/seller" className="text-[9px] font-bold uppercase underline">Seller space</Link></div>
    <p className="mt-12 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">CREATOR DISTRICT</p>
    <h1 className="mt-2 text-4xl font-black uppercase">STYLE IT.<br/>SHARE THE LOOK.</h1>
    {!profile?<form onSubmit={apply} className="mt-8 max-w-xl space-y-4 border border-neutral-200 bg-white p-5 sm:p-7">
      <h2 className="text-sm font-black uppercase">Apply as a fashion creator</h2>
      <label className="block text-[9px] font-bold uppercase">Display name<input required value={displayName} onChange={e=>setDisplayName(e.target.value)} className="mt-2 w-full border p-3 text-sm font-normal normal-case"/></label>
      <label className="block text-[9px] font-bold uppercase">Username<input required pattern="[a-zA-Z0-9_.]{3,30}" value={username} onChange={e=>setUsername(e.target.value)} className="mt-2 w-full border p-3 text-sm font-normal normal-case"/></label>
      <label className="block text-[9px] font-bold uppercase">Short bio<textarea rows={3} value={bio} onChange={e=>setBio(e.target.value)} className="mt-2 w-full border p-3 text-sm font-normal normal-case"/></label>
      <label className="block text-[9px] font-bold uppercase">Instagram link<input value={instagram} onChange={e=>setInstagram(e.target.value)} className="mt-2 w-full border p-3 text-sm font-normal normal-case"/></label>
      <label className="block text-[9px] font-bold uppercase">TikTok link<input value={tiktok} onChange={e=>setTiktok(e.target.value)} className="mt-2 w-full border p-3 text-sm font-normal normal-case"/></label>
      <button disabled={busy} className="w-full bg-black p-4 text-[9px] font-bold uppercase tracking-widest text-white">{busy?"Submitting...":"Submit creator application"}</button>
      {message&&<p role="status" className="text-xs text-neutral-600">{message}</p>}
    </form>:<>
      <div className="mt-6 border border-neutral-200 bg-white p-5"><p className="text-sm font-bold">{profile.display_name} <span className="ml-2 text-[9px] uppercase text-neutral-500">{profile.status}</span></p><p className="mt-1 text-xs text-neutral-500">@{profile.username}</p></div>
      {profile.status==="approved"?<div className="mt-6 grid gap-6 md:grid-cols-2">
        <form onSubmit={createLook} className="space-y-4 border border-neutral-200 bg-white p-5"><h2 className="text-sm font-black uppercase">Create an outfit draft</h2>
          <label className="block text-[9px] font-bold uppercase">Look title<input required value={title} onChange={e=>setTitle(e.target.value)} className="mt-2 w-full border p-3 text-sm font-normal normal-case"/></label>
          <label className="block text-[9px] font-bold uppercase">Description<textarea value={description} onChange={e=>setDescription(e.target.value)} rows={3} className="mt-2 w-full border p-3 text-sm font-normal normal-case"/></label>
          <label className="block text-[9px] font-bold uppercase">Outfit photo<input required type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setPhoto(e.target.files?.[0]||null)} className="mt-2 block w-full text-xs font-normal normal-case"/></label>
          <button disabled={busy} className="w-full bg-black p-4 text-[9px] font-bold uppercase text-white">{busy?"Saving...":"Save draft"}</button>
        </form>
        <div className="border border-neutral-200 bg-white p-5"><h2 className="text-sm font-black uppercase">Your looks</h2><div className="mt-4 space-y-3">{outfits.map(o=><div key={o.id} className="flex gap-3 border-b pb-3">{o.cover_image_url&&<img src={o.cover_image_url} alt="" className="h-16 w-14 object-cover"/>}<div><p className="text-xs font-bold">{o.title}</p><p className="mt-1 text-[9px] uppercase text-neutral-500">{o.status}</p></div></div>)}</div></div>
      </div>:<p className="mt-5 max-w-xl text-sm text-neutral-600">Your application is awaiting review. Once approved, you can publish styled outfit inspiration and tag marketplace products.</p>}
      {message&&<p className="mt-4 text-xs text-neutral-600">{message}</p>}
    </>}
  </div></main>;
}
