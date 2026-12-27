import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://olegmoshkovich.im"),
  title: "Oleg Moshkovich",
  description:
    "PRODUCT ARCHITECT MAKING COMPLEXITY FEEL SIMPLE, AND SYSTEMS FEEL HUMAN.",
  keywords: ["Product architecture", "moshkovich", "oleg moshkovich"],
  openGraph: {
    title: "Oleg Moshkovich",
    description:
      "PRODUCT ARCHITECT MAKING COMPLEXITY FEEL SIMPLE, AND SYSTEMS FEEL HUMAN.",
    images: ["/ui/og.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.className}>
      <body>{children}</body>
    </html>
  );
}
