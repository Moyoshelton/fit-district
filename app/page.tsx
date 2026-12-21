import type { Metadata } from "next";
import HomeClient from "../components/HomeClient";

export const metadata: Metadata = {
  title: "Discover Zimbabwean Fashion Brands & Independent Designers",
  description:
    "Explore Zimbabwean fashion brands, independent clothing labels, streetwear and local creators on FIT DISTRICT. Discover local style and find your fit.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    url: "/",
    title: "Discover Zimbabwean Fashion Brands & Independent Designers",
    description:
      "Explore Zimbabwean fashion brands, independent clothing labels, streetwear and local creators on FIT DISTRICT.",
  },
};

export default function HomePage() {
  return <HomeClient />;
}
