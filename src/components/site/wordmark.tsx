/**
 * The mark is an M drawn as a rising price line over a hairline tape: the market, in
 * one stroke. Its geometry is exported so the loader can trace the same line. It uses
 * `currentColor`, so it takes the colour of the text around it.
 */
export const MARK_PATH = "M3.7 19.4 7 6 11.75 14.7 16 4.9 20.3 19.4";
export const MARK_BASELINE = "M2.6 21.2H21.4";
export const MARK_TICKS = "M2.6 21.2V19.95M21.4 21.2V19.95";
export const MARK_CENTER_TICK = "M12 21.2V19.95";

export function Mark({
  className = "size-[1.375rem]",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={className}
      stroke="currentColor"
      strokeWidth="2.15"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={MARK_BASELINE} strokeWidth="0.8" opacity="0.32" />
      <path d={MARK_TICKS} strokeWidth="0.8" opacity="0.55" />
      <path d={MARK_CENTER_TICK} strokeWidth="0.8" opacity="0.38" />
      <path d={MARK_PATH} />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5 text-ink">
      <Mark />
      <span
        translate="no"
        className="font-serif text-[1.1875rem] leading-none tracking-[-0.012em]"
      >
        Market Clash
      </span>
    </span>
  );
}
