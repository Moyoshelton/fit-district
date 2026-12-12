"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function CheckoutPage() {
  const [count,setCount]=useState(0);
  useEffect(()=>{
    try{const bag=JSON.parse(localStorage.getItem("fit-district-bag")||"[]");setCount(bag.reduce((sum:number,item:any)=>sum+(item.quantity||0),0));}catch{setCount(0);}
  },[]);
  return <main className="min-h-screen bg-white px-4 py-10 text-black"><div className="mx-auto max-w-xl">
    <Link href="/" className="text-xs font-black tracking-widest">FIT DISTRICT</Link>
    <p className="mt-14 text-[9px] font-bold uppercase tracking-[.2em] text-neutral-500">CHECKOUT</p>
    <h1 className="mt-2 text-4xl font-black uppercase">ALMOST YOURS.</h1>
    <div className="mt-6 border border-neutral-200 p-6">
      <p className="text-sm font-bold">Your bag contains {count} {count===1?"item":"items"}.</p>
      <p className="mt-3 text-sm leading-6 text-neutral-600">We&apos;re finishing the Zimbabwe checkout and payment integrations. We won&apos;t collect payment details or pretend an order has been placed until a supported payment provider is connected and tested.</p>
      <p className="mt-4 text-[9px] font-bold uppercase tracking-widest text-neutral-500">No payment has been taken.</p>
      <Link href="/#bag" className="mt-6 inline-flex bg-black px-5 py-4 text-[9px] font-bold uppercase tracking-widest text-white">Return to your bag</Link>
    </div>
  </div></main>;
}
