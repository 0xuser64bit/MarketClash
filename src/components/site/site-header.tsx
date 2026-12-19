import Link from "next/link";
import { Suspense } from "react";
import { WalletButton } from "@/components/wallet/wallet-button";
import { NavLinks, NavList } from "./nav-links";
import { Wordmark } from "./wordmark";

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="shell flex h-16 items-center gap-6">
        <Link href="/" aria-label="Market Clash home" className="-ml-1 p-1">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="hidden sm:flex">
          <Suspense fallback={<NavList pathname={null} layout="bar" />}>
            <NavLinks layout="bar" />
          </Suspense>
        </nav>
        <div className="ml-auto flex items-center gap-5">
          <p
            className="caps hidden items-center gap-2 md:flex"
            title="Solana devnet: test SOL and demo cards with no monetary value"
          >
            <span aria-hidden className="size-1.5 rounded-full bg-gold" />
            Devnet
          </p>
          <WalletButton variant="secondary" />
        </div>
      </div>
      <nav
        aria-label="Main (mobile)"
        className="flex border-t border-line sm:hidden"
      >
        <Suspense fallback={<NavList pathname={null} layout="tabs" />}>
          <NavLinks layout="tabs" />
        </Suspense>
      </nav>
    </header>
  );
}
