import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Market Clash",
  description: "Competitive multiplayer collectible card battles on Solana.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
