import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = "https://fitdistrict.synexistech.co.zw";
const siteTitle = "FIT DISTRICT | Zimbabwean Fashion Brands & Independent Designers";
const siteDescription =
  "Discover independent Zimbabwean fashion brands, clothing, streetwear and local creators on FIT DISTRICT. Explore local style and find your fit.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteTitle,
    template: "%s | FIT DISTRICT",
  },
  description: siteDescription,
  applicationName: "FIT DISTRICT",
  keywords: [
    "Zimbabwean fashion",
    "Zimbabwe clothing brands",
    "Zimbabwe fashion marketplace",
    "independent fashion designers",
    "streetwear Zimbabwe",
    "shop local fashion",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: "FIT DISTRICT",
    title: siteTitle,
    description: siteDescription,
    locale: "en_ZW",
    images: [
      {
        url: "/images/fit-district-hero.webp",
        width: 1600,
        height: 900,
        alt: "FIT DISTRICT — independent fashion and Zimbabwean style",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: ["/images/fit-district-hero.webp"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
            <body className="min-h-full flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([
              {
                "@context": "https://schema.org",
                "@type": "Organization",
                name: "FIT DISTRICT",
                url: "https://fitdistrict.synexistech.co.zw/",
                description: "A platform discovering independent Zimbabwean fashion brands, clothing and local creators.",
              },
              {
                "@context": "https://schema.org",
                "@type": "WebSite",
                name: "FIT DISTRICT",
                url: "https://fitdistrict.synexistech.co.zw/",
                inLanguage: "en-ZW",
                description: "Discover independent Zimbabwean fashion brands, clothing, streetwear and local creators.",
              },
            ]),
          }}
        />
        {children}
      </body>
    </html>
  );
}
