import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import { Splash } from "@/components/site/page-loader";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Market Clash", template: "%s · Market Clash" },
  description:
    "A 1v1 card duel on live crypto prices. Every card is a leveraged position: call it long or short, out-earn the other side, and settle on Solana. Real time on MagicBlock Ephemeral Rollups.",
  applicationName: "Market Clash",
  openGraph: {
    title: "Market Clash",
    description:
      "A 1v1 card duel on live crypto prices, real time on MagicBlock Ephemeral Rollups.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">
        <a
          href="#main"
          className="sr-only rounded-sm bg-action px-3 py-2 text-sm font-medium text-action-ink focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50"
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
        <Splash />
      </body>
    </html>
  );
}
