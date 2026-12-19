/**
 * The mark is an M drawn as a price line: the market, in one stroke. It uses
 * `currentColor`, so it takes the colour of the text around it.
 */
export function Mark({ className = "size-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden
      className={className}
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 16.5 6 4.5l4 8.5 3.5-6 4 9.5" />
      <path d="M1 18.6h18" strokeWidth="1" opacity="0.5" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5 text-ink">
      <Mark />
      <span
        translate="no"
        className="font-serif text-[1.1875rem] leading-none tracking-[-0.01em]"
      >
        Market Clash
      </span>
    </span>
  );
}
