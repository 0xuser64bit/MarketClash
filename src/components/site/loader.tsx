import styles from "./loader.module.css";
import { MARK_PATH } from "./wordmark";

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
          strokeWidth="2.7"
        />
        <path
          className={styles.pulse}
          pathLength={1}
          d={MARK_PATH}
          strokeWidth="3"
        />
      </g>
    </svg>
  );
}

/**
 * The mark, plotting itself: a hairline tape, the price line drawing the M with a
 * live nib, then a short ink pulse quoting along the finished line. There is no
 * visible copy; `label` is announced to assistive technology only. Without a label
 * the loader is decorative and hidden from assistive technology.
 *
 * The mark belongs to page-level loads only (route transitions, the splash, the
 * arena boot). A panel waiting on a read uses `Reading` instead.
 */
export function Loader({
  label,
  className = "",
}: {
  /** Screen-reader status text; nothing is rendered visibly around the mark. */
  label?: string;
  className?: string;
}) {
  const statusProps = label
    ? ({ role: "status", "aria-live": "polite" } as const)
    : ({ "aria-hidden": true } as const);
  return (
    <span {...statusProps} className={`${styles.stacked} ${className}`}>
      <WideMark />
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

/**
 * A panel waiting on a read: the label in caps over a hairline that quotes a short
 * ink segment back and forth. Deliberately quiet — the mark animation is reserved
 * for page-level loads.
 */
export function Reading({
  label,
  className = "",
}: {
  label: string;
  className?: string;
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={`${styles.reading} ${className}`}
    >
      <span className={styles.label}>{label}</span>
      <span aria-hidden className={styles.sweep} />
    </span>
  );
}
