import type { Metadata } from "next";
import { EB_Garamond, IM_Fell_English, IM_Fell_English_SC } from "next/font/google";
import "./globals.css";

const garamond = EB_Garamond({
  variable: "--font-garamond",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});

const fell = IM_Fell_English({
  variable: "--font-fell",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
});

const fellSc = IM_Fell_English_SC({
  variable: "--font-fellsc",
  subsets: ["latin"],
  weight: ["400"],
});

export const metadata: Metadata = {
  title: "Flood Relief Planner — HackSphere '26",
  description:
    "Reads a pack of messy relief messages and plans a five-day flood relief operation. The model only reads; plain code plans, checks and explains.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${garamond.variable} ${fell.variable} ${fellSc.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
