import Link from "next/link";
import { WalletButton } from "@/components/wallet/wallet-button";

const NAV = [
  { href: "/play", label: "Play" },
  { href: "/collection", label: "Collection" },
  { href: "/leaderboard", label: "Leaderboard" },
];

export function SiteHeader() {
  return (
    <header className="border-b border-white/10 bg-background/80 backdrop-blur">
      <div className="mx-auto flex w-full max-w-7xl items-center gap-6 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 text-lg font-bold tracking-tight"
        >
          <span
            aria-hidden
            className="grid size-7 place-items-center rounded-md bg-violet-500 text-sm"
          >
            MC
          </span>
          Market Clash
        </Link>
        <nav aria-label="Main" className="hidden gap-1 sm:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-md px-3 py-2 text-sm text-foreground/75 hover:bg-white/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-violet-400"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-1 text-xs font-medium text-amber-200 md:inline">
            Solana devnet
          </span>
          <WalletButton />
        </div>
      </div>
      <nav
        aria-label="Main (mobile)"
        className="flex gap-1 px-4 pb-2 sm:hidden"
      >
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-md px-3 py-1.5 text-sm text-foreground/75 hover:bg-white/5"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
