import type { Metadata } from "next";
import SellPageClient from "../../components/SellPageClient";

export const metadata: Metadata = {
  title: "Sell on FIT DISTRICT | Apply as a Zimbabwean Fashion Brand",
  description: "Bring your Zimbabwean clothing brand or independent fashion store to FIT DISTRICT. Apply to showcase your collection in the local fashion marketplace.",
  alternates: { canonical: "/sell" },
  openGraph: {
    type: "website",
    title: "Sell on FIT DISTRICT",
    description: "Apply to bring your clothing brand or independent fashion store to FIT DISTRICT.",
    url: "https://fitdistrict.synexistech.co.zw/sell",
  },
};

export default function SellPage() {
  return <SellPageClient />;
}
