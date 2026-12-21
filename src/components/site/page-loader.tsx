import { Loader } from "./loader";
import styles from "./page-loader.module.css";

/**
 * Loading field for a page-level wait: only the mark animation, smaller than the
 * splash, centred on the nearest positioned ancestor — the content area for route
 * transitions, the arena for the game boot. The header and footer stay in place.
 * The status label is screen-reader only.
 */
export function PageLoader({
  label,
  leaving = false,
  className = "",
}: {
  /** Screen-reader status text; nothing is rendered visibly around the mark. */
  label?: string;
  /** Fade the field out and release pointer events. */
  leaving?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden={!label ? true : undefined}
      className={`${styles.page} ${leaving ? styles.leaving : ""} ${className}`}
    >
      <Loader label={label} />
    </div>
  );
}

/**
 * A whole-page wait on data (a Solana read, not a route transition): the page
 * loader centred in the content column, below the header.
 */
export function PageGate({ label }: { label: string }) {
  return (
    <div className="relative min-h-[45vh] flex-1">
      <PageLoader label={label} />
    </div>
  );
}

/**
 * First-load splash: the mark animation on a full white field, no copy. CSS dismisses
 * it once the line has drawn, so it still clears with scripts off and never traps the
 * page; reduced motion skips it entirely.
 */
export function Splash() {
  return (
    <div aria-hidden="true" className={styles.splash}>
      <Loader />
    </div>
  );
}
