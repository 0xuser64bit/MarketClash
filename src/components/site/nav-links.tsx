"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV, activeHref } from "./nav";

const LAYOUT = {
  bar: "relative flex h-16 items-center px-3 text-sm",
  tabs: "relative flex h-11 flex-1 items-center justify-center text-sm",
} as const;

/** The links themselves; `pathname` is null while the route is still resolving. */
export function NavList({
  pathname,
  layout,
}: {
  pathname: string | null;
  layout: keyof typeof LAYOUT;
}) {
  const active = activeHref(pathname);
  return NAV.map((item) => {
    const current = item.href === active;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={current ? "page" : undefined}
        className={`${LAYOUT[layout]} transition-colors duration-150 ${
          current
            ? "text-ink after:absolute after:inset-x-3 after:-bottom-px after:h-px after:bg-ink"
            : "text-ink-2 hover:text-ink"
        }`}
      >
        {item.label}
      </Link>
    );
  });
}

/** Navigation with the current section marked. Wrap in Suspense (dynamic routes). */
export function NavLinks({ layout }: { layout: keyof typeof LAYOUT }) {
  return <NavList pathname={usePathname()} layout={layout} />;
}
