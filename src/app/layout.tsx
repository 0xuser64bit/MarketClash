import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Market Clash", template: "%s · Market Clash" },
  description:
    "1v1 trading card battles on live crypto prices. Pick a card, go long or short, and settle on Solana: real-time on MagicBlock Ephemeral Rollups.",
  applicationName: "Market Clash",
  openGraph: {
    title: "Market Clash",
    description:
      "1v1 trading card battles on live crypto prices, real-time on MagicBlock Ephemeral Rollups.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0d12",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">
        <a
          href="#main"
          className="sr-only rounded-md bg-violet-500 px-3 py-2 text-white focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
        >
          Skip to content
        </a>
        <Providers>
          <SiteHeader />
          <div id="main" className="flex flex-1 flex-col">
            {children}
          </div>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
