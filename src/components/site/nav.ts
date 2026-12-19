/** The site's sections, shared by the header (client) and the footer (server). */
export const NAV = [
  { href: "/play", label: "Play" },
  { href: "/collection", label: "Collection" },
  { href: "/leaderboard", label: "Leaderboard" },
] as const;

/** A match is played from the lobby, so the match room counts as Play. */
export function activeHref(pathname: string | null): string | null {
  if (!pathname) return null;
  if (pathname.startsWith("/match/")) return "/play";
  return (
    NAV.find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    )?.href ?? null
  );
}
