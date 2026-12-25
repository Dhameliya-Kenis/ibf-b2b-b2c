import type { Metadata } from "next";
import { connection } from "next/server";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { getServerSession } from "next-auth";
import "./globals.css";
import { Providers } from "@/components/providers";
import { authOptions } from "@/lib/server/auth";
import { getSellerEnvConfig } from "@/lib/server/env";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["500", "600", "700", "800"],
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "IBF — Ilentine Beltin Filtec | B2C & B2B Liquid Detergents & Cleaning Solutions",
  description:
    "Ilentine Beltin Filtec (IBF): industrial & household cloth washing liquids, dishwashing gels, and surface cleaners in 1L, 5L, 10L & 20L packs with GST invoicing.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();
  const [session, sellerEnv] = await Promise.all([
    getServerSession(authOptions),
    Promise.resolve(getSellerEnvConfig()),
  ]);

  return (
    <html
      lang="en"
      className={`${inter.variable} ${jakarta.variable} ${jetbrains.variable}`}
    >
      <body className="min-h-screen bg-[#FAF9F6] text-[#1A1A1A] antialiased">
        <Providers
          session={session}
          sellerInfo={{
            legalName: sellerEnv.legalName,
            gstin: sellerEnv.gstin,
          }}
        >
          {children}
        </Providers>
      </body>
    </html>
  );
}
