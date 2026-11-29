import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { person, film } from "@/data/opening";

const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-serif",
});

const sans = Instrument_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

const host = process.env.VERCEL_URL;

export const metadata: Metadata = {
  metadataBase: host ? new URL(`https://${host}`) : new URL("http://localhost:3000"),
  title: person.name,
  description: person.role,
  openGraph: {
    type: "website",
    title: person.name,
    description: person.role,
    images: [
      {
        url: film.poster,
        width: film.width,
        height: film.height,
        alt: "A woman stands at a lake-house pool, the still from a realtor Reel.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: person.name,
    description: person.role,
    images: [film.poster],
  },
};

export const viewport: Viewport = {
  themeColor: "#163246",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
