import { Loader } from "./loader";
import styles from "./page-loader.module.css";

/**
 * Full-viewport loading field: only the mark animation, centred on the desk. The
 * status label is screen-reader only. Used by route loading and the arena boot.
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
      <Loader layout="stacked" label={label} />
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
      <Loader layout="stacked" />
    </div>
  );
}
