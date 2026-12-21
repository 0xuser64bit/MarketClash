"use client";

import { useRef } from "react";
import { CardImage } from "@/components/cards/card-image";
import { DIRECTION_LONG, formatPnl, positionPnlCents } from "@/lib/rules";
import styles from "./hero-stage.module.css";

/** The worked long from the rules: SOL Legendary at 50×, +0.42%, Bull Run ×2. */
const LONG_SOL = formatPnl(
  positionPnlCents(DIRECTION_LONG, 18_240_000_000n, 18_316_608_000n, 3, 1),
);

/**
 * Three real cards fanned in 3D over a drawn price tape. The deck follows a mouse
 * pointer a few degrees; each card lifts towards the light on hover. Nothing moves
 * on its own after the opening deal, and reduced motion shows the fan still.
 */
export function HeroStage() {
  const stage = useRef<HTMLDivElement>(null);

  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = stage.current;
    if (!el || event.pointerType !== "mouse") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    const px = (event.clientX - box.left) / box.width - 0.5;
    const py = (event.clientY - box.top) / box.height - 0.5;
    el.style.setProperty("--ry", `${(px * 16).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${(-py * 12).toFixed(2)}deg`);
    el.style.setProperty("--px", px.toFixed(3));
    el.style.setProperty("--py", py.toFixed(3));
  };

  const leave = () => {
    const el = stage.current;
    if (!el) return;
    el.style.removeProperty("--ry");
    el.style.removeProperty("--rx");
    el.style.removeProperty("--px");
    el.style.removeProperty("--py");
  };

  return (
    <div
      ref={stage}
      role="img"
      aria-label="A hand of three Market Clash cards: BTC Epic, SOL Legendary and ETH Rare, over a rising price line"
      className={styles.stage}
      onPointerMove={move}
      onPointerLeave={leave}
    >
      <svg
        aria-hidden
        className={styles.trace}
        viewBox="0 0 760 460"
        preserveAspectRatio="none"
      >
        <g className={styles.ledger}>
          <line x1="0" y1="80" x2="760" y2="80" />
          <line x1="0" y1="170" x2="760" y2="170" />
          <line x1="0" y1="260" x2="760" y2="260" />
          <line x1="0" y1="350" x2="760" y2="350" />
        </g>
        <path
          pathLength={1}
          className={styles.tracePath}
          d="M-20 392 L70 366 L112 382 L185 310 L236 330 L312 240 L360 272 L438 176 L502 206 L578 116 L642 148 L784 42"
        />
        <path
          pathLength={1}
          className={styles.tracePathGhost}
          d="M-20 420 L84 404 L150 356 L214 372 L290 312 L354 330 L430 260 L498 282 L570 214 L640 228 L784 150"
        />
        <circle cx="438" cy="176" r="4" className={styles.traceDot} />
        <circle cx="578" cy="116" r="4" className={styles.traceDot} />
        <circle cx="784" cy="42" r="5.5" className={styles.traceDot} />
      </svg>
      <div aria-hidden className={styles.halo} />

      <div className={styles.deck}>
        <div className={`${styles.slot} ${styles.left}`}>
          <div className={styles.face}>
            <CardImage
              assetIndex={1}
              rarityIndex={2}
              width={260}
              decorative
              className="w-full rounded-card"
            />
          </div>
        </div>
        <div className={`${styles.slot} ${styles.right}`}>
          <div className={styles.face}>
            <CardImage
              assetIndex={2}
              rarityIndex={1}
              width={260}
              decorative
              className="w-full rounded-card"
            />
          </div>
        </div>
        <div className={`${styles.slot} ${styles.center}`}>
          <div className={styles.face}>
            <CardImage
              assetIndex={0}
              rarityIndex={3}
              width={280}
              decorative
              preload
              className="w-full rounded-card"
            />
          </div>
        </div>
      </div>

      <div aria-hidden className={`${styles.chip} ${styles.chipLong}`}>
        <span className={styles.chipKicker}>Long · SOL 50×</span>
        <span className={styles.chipValue}>{LONG_SOL}</span>
      </div>
      <div aria-hidden className={`${styles.chip} ${styles.chipEvent}`}>
        <span className={styles.chipKicker}>Market event</span>
        <span className={styles.chipEventValue}>Bull Run ×2</span>
      </div>
    </div>
  );
}
