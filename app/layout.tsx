import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { LangProvider } from "@/components/lang-provider";
import { getLang } from "@/lib/i18n/server";

const font = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "LocalProof — AI Local Discovery for Busan Travelers",
  description:
    "Discover verified local businesses in Busan with AI search, booking, and Solana USDC payment.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lang = await getLang();
  return (
    <html lang={lang} className={font.className}>
      <body className="min-h-screen antialiased">
        <LangProvider initialLang={lang}>
          <SiteHeader lang={lang} />
          <main>{children}</main>
          <SiteFooter lang={lang} />
        </LangProvider>
      </body>
    </html>
  );
}
