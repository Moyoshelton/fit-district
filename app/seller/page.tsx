"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";

type Store = { id: string; name: string; status: string };
type Category = { id: string; name: string };

export default function SellerPage() {
  const supabase = createClient();
  const [user,setUser] = useState<any>(null);
  const [store,setStore] = useState<Store|null>(null);
  const [categories,setCategories] = useState<Category[]>([]);
  const [items,setItems] = useState<any[]>([]);
  const [name,setName] = useState("");
  const [description,setDescription] = useState("");
  const [price,setPrice] = useState("");
  const [stock,setStock] = useState("1");
  const [category,setCategory] = useState("");
  const [photo,setPhoto] = useState<File|null>(null);
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);

  async function load() {
    const {data:{user}} = await supabase.auth.getUser();
    if(!user){ window.location.href="/login?next=/seller"; return; }
    setUser(user);
    const [{data:members},{data:cats}] = await Promise.all([
      supabase.from("seller_members").select("store_id,seller_stores(id,name,status)").eq("user_id",user.id).limit(1),
      supabase.from("categories").select("id,name").eq("is_active",true).order("display_order")
    ]);
    setCategories(cats||[]);
    const membership:any = members?.[0];
    const storeData = Array.isArray(membership?.seller_stores) ? membership.seller_stores[0] : membership?.seller_stores;
    if(storeData){ setStore(storeData); await loadProducts(storeData.id); }
  }
  async function loadProducts(storeId:string) {
    const {data} = await supabase.from("products").select("id,name,price_cents,status,product_images(image_url)").eq("store_id",storeId).order("created_at",{ascending:false});
    setItems(data||[]);
  }
  useEffect(()=>{ void load(); },[]);

  async function addProduct(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!store||!user) return;
    setBusy(true); setMessage("");
    try {
      let imageUrl = "";
      if(photo){
        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
        if (!allowedTypes.includes(photo.type)) throw new Error("Use a JPG, PNG or WebP product photo.");
        if (photo.size > 5 * 1024 * 1024) throw new Error("Product photos must be 5 MB or smaller.");
        const ext = photo.type === "image/png" ? "png" : photo.type === "image/webp" ? "webp" : "jpg";
        // Product media is stored under the store ID so Storage RLS can verify
        // that the uploader is a member of this approved store.
        const path = `${store.id}/products/${crypto.randomUUID()}.${ext}`;
        const upload = await supabase.storage.from("product-media").upload(path, photo, {
          upsert: false,
          contentType: photo.type,
          cacheControl: "31536000",
        });
        if (upload.error) throw upload.error;
        imageUrl = supabase.storage.from("product-media").getPublicUrl(path).data.publicUrl;
      }
      const slug=name.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
      const created=await supabase.from("products").insert({
        store_id:store.id,category_id:category||null,name:name.trim(),slug,
        description:description.trim(),brand_name:store.name,price_cents:Math.round(Number(price)*100),status:"draft"
      }).select("id").single();
      if(created.error) throw created.error;
      const variant=await supabase.from("product_variants").insert({product_id:created.data.id,size:"ONE_SIZE",colour:"DEFAULT",price_cents:Math.round(Number(price)*100)}).select("id").single();
      if(variant.error) throw variant.error;
      const inv=await supabase.from("inventory").insert({variant_id:variant.data.id,quantity_on_hand:Math.max(0,Number(stock)),quantity_reserved:0});
      if(inv.error) throw inv.error;
      if(imageUrl){
        const image=await supabase.from("product_images").insert({product_id:created.data.id,image_url:imageUrl,alt_text:name,display_order:0,is_primary:true});
        if(image.error) throw image.error;
      }
      setName("");setDescription("");setPrice("");setStock("1");setPhoto(null);
      setMessage("Product saved as a draft. It will not appear publicly until it is reviewed and published.");
      await loadProducts(store.id);
    } catch(error) { setMessage(error instanceof Error ? error.message : "Could not save product."); }
    finally { setBusy(false); }
  }

  async function publish(id:string) {
    if(!store) return;
    const {error}=await supabase.from("products").update({status:"pending"}).eq("id",id).eq("store_id",store.id);
    setMessage(error ? error.message : "Product submitted for review. It will appear publicly after approval.");
    await loadProducts(store.id);
  }

  async function signOut(){ await supabase.auth.signOut(); window.location.href="/"; }

  return <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black"><div className="mx-auto max-w-5xl">
    <div className="flex items-center justify-between"><Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link><button onClick={signOut} className="text-[9px] font-bold uppercase tracking-widest underline">Sign out</button></div>
    <div className="mt-10"><p className="text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">SELLER SPACE</p><h1 className="mt-2 text-4xl font-black uppercase">YOUR STORE.</h1></div>
    {!store ? <div className="mt-6 border border-neutral-200 bg-white p-6"><h2 className="font-bold">No approved store linked yet.</h2><p className="mt-2 text-sm text-neutral-600">Submit your seller application. Once the team approves it and links your store, your catalogue tools will appear here.</p><Link href="/sell" className="mt-4 inline-block bg-black px-5 py-3 text-[9px] font-bold uppercase tracking-widest text-white">Apply to sell</Link></div> :
    <><div className="mt-5 border border-neutral-200 bg-white p-5"><div className="flex items-center justify-between"><h2 className="text-lg font-black uppercase">{store.name}</h2><span className="text-[9px] uppercase tracking-widest text-neutral-500">{store.status}</span></div>
      {store.status!=="approved" && <p className="mt-2 text-xs text-neutral-600">Your store is awaiting approval. Product publishing is unavailable until approval.</p>}
    </div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1fr]">
      <form onSubmit={addProduct} className="space-y-4 border border-neutral-200 bg-white p-5">
        <h2 className="text-sm font-black uppercase">Add a product</h2>
        <label className="block text-[9px] font-bold uppercase tracking-wider">Product name<input required value={name} onChange={e=>setName(e.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case"/></label>
        <label className="block text-[9px] font-bold uppercase tracking-wider">Description<textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case"/></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-[9px] font-bold uppercase tracking-wider">Price (USD)<input required min="0.01" step="0.01" type="number" value={price} onChange={e=>setPrice(e.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case"/></label>
          <label className="block text-[9px] font-bold uppercase tracking-wider">Stock<input required min="0" step="1" type="number" value={stock} onChange={e=>setStock(e.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case"/></label>
        </div>
        <label className="block text-[9px] font-bold uppercase tracking-wider">Category<select value={category} onChange={e=>setCategory(e.target.value)} className="mt-2 w-full border border-neutral-300 p-3 text-sm font-normal normal-case"><option value="">Choose category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="block text-[9px] font-bold uppercase tracking-wider">Product photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setPhoto(e.target.files?.[0]||null)} className="mt-2 block w-full text-xs font-normal normal-case"/></label>
        <button disabled={busy||store.status!=="approved"} className="w-full bg-black p-4 text-[9px] font-bold uppercase tracking-widest text-white disabled:opacity-40">{busy?"Saving...":"Save product draft"}</button>
        {message&&<p role="status" className="text-xs text-neutral-600">{message}</p>}
      </form>
      <div className="border border-neutral-200 bg-white p-5"><h2 className="text-sm font-black uppercase">Your catalogue ({items.length})</h2><div className="mt-4 space-y-3">{items.map(item=><div key={item.id} className="flex items-center gap-3 border-b border-neutral-100 pb-3"><div className="h-16 w-14 overflow-hidden bg-neutral-100">{item.product_images?.[0]?.image_url&&<img src={item.product_images[0].image_url} alt="" className="h-full w-full object-cover"/>}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{item.name}</p><p className="mt-1 text-[9px] uppercase text-neutral-500">${(item.price_cents/100).toFixed(2)} · {item.status}</p></div>{item.status==="draft"&&store.status==="approved"&&<button onClick={()=>publish(item.id)} className="text-[8px] font-bold uppercase underline">Submit for review</button>}</div>)}</div></div>
    </div></>}
  </div></main>;
}
