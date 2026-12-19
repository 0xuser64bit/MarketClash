import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main className="shell flex flex-1 flex-col justify-center py-24">
      <div className="flex max-w-xl flex-col items-start gap-5">
        <p className="caps">404</p>
        <h1 className="font-serif text-4xl leading-tight sm:text-5xl">
          No such page.
        </h1>
        <p className="text-ink-2">
          The address does not match anything here. Matches live at
          <span className="figure text-ink"> /match/&lt;address&gt;</span>; the
          lobby lists yours.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/play" className={buttonClass("primary")}>
            Go to the lobby
          </Link>
          <Link href="/" className={buttonClass("secondary")}>
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
