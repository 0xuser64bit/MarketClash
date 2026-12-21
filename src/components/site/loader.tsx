import styles from "./loader.module.css";
import {
  MARK_BASELINE,
  MARK_CENTER_TICK,
  MARK_PATH,
  MARK_TICKS,
} from "./wordmark";

export type LoaderLayout = "inline" | "stacked";

const RULER_TICKS =
  "M12 46.4V45.2M20 46.4V45.2M28 46.4V45.2M36 46.4V45.2M44 46.4V45.2M52 46.4V45.2M68 46.4V45.2M76 46.4V45.2M84 46.4V45.2M92 46.4V45.2M100 46.4V45.2M108 46.4V45.2";

function WideMark() {
  return (
    <svg
      viewBox="0 0 120 56"
      fill="none"
      stroke="currentColor"
      aria-hidden
      className={styles.wide}
    >
      <path
        className={styles.tapeLine}
        pathLength={1}
        d="M4 46.4H116"
        strokeWidth="0.55"
        opacity="0.32"
      />
      <path className={styles.tapeRuler} d={RULER_TICKS} strokeWidth="0.6" />
      <path
        className={styles.tapeEnds}
        d="M4 46.4V43.4M116 46.4V43.4"
        strokeWidth="0.6"
      />
      <path className={styles.tapeCenter} d="M60 46.4V43.7" strokeWidth="0.6" />
      <g
        transform="translate(36 4) scale(2)"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          className={styles.line}
          pathLength={1}
          d={MARK_PATH}
          strokeWidth="2.15"
        />
        <path
          className={styles.nib}
          pathLength={1}
          d={MARK_PATH}
          strokeWidth="2.75"
        />
        <path
          className={styles.pulse}
          pathLength={1}
          d={MARK_PATH}
          strokeWidth="3.25"
        />
      </g>
    </svg>
  );
}

function CompactMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      aria-hidden
      className={styles.compact}
    >
      <path
        className={styles.tapeLine}
        pathLength={1}
        d={MARK_BASELINE}
        strokeWidth="0.8"
        opacity="0.32"
      />
      <path className={styles.tapeEnds} d={MARK_TICKS} strokeWidth="0.8" />
      <path
        className={styles.tapeCenter}
        d={MARK_CENTER_TICK}
        strokeWidth="0.8"
      />
      <g strokeLinecap="round" strokeLinejoin="round">
        <path
          className={styles.line}
          pathLength={1}
          d={MARK_PATH}
          strokeWidth="2.15"
        />
        <path
          className={styles.nib}
          pathLength={1}
          d={MARK_PATH}
          strokeWidth="2.6"
        />
        <path
          className={styles.pulse}
          pathLength={1}
          d={MARK_PATH}
          strokeWidth="2.85"
        />
      </g>
    </svg>
  );
}

/**
 * The mark, plotting itself: a hairline tape, the price line drawing the M with a
 * live nib, then a short ink pulse quoting along the finished line. `stacked` adds
 * the serif name for the arena's loading card; `inline` sits beside a status line.
 * Without a label the loader is decorative and hidden from assistive technology.
 */
export function Loader({
  label,
  layout = "inline",
  size = "md",
  name = false,
  className = "",
}: {
  /** Visible status text; omit it when a parent already announces the wait. */
  label?: string;
  layout?: LoaderLayout;
  /** Compact inline loader for panels; ignored by the stacked layout. */
  size?: "sm" | "md";
  /** Show the serif wordmark under the mark in the stacked layout. */
  name?: boolean;
  className?: string;
}) {
  const stacked = layout === "stacked";
  const statusProps = label
    ? ({ role: "status", "aria-live": "polite" } as const)
    : ({ "aria-hidden": true } as const);
  const rootClass = [
    stacked ? styles.stacked : styles.inline,
    !stacked && size === "sm" ? styles.sm : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div {...statusProps} className={rootClass}>
      {stacked ? <WideMark /> : <CompactMark />}
      {stacked
        ? (name || label) && (
            <div className={styles.caption}>
              {name && (
                <span
                  translate="no"
                  className="font-serif text-[1.3125rem] leading-none tracking-[-0.012em] text-ink"
                >
                  Market Clash
                </span>
              )}
              {label && <span className={styles.label}>{label}</span>}
            </div>
          )
        : label && <span className={styles.label}>{label}</span>}
    </div>
  );
}
