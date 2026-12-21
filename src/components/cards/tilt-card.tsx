"use client";

import { useRef } from "react";
import styles from "./tilt-card.module.css";

/** How far the card tips at the pointer, in degrees at the far edge. */
const TILT_DEG = 10;

/**
 * A card you can almost pick up: it tips towards the pointer on a preserve-3d
 * stage, with a soft sheen that follows the light, and settles back when the
 * pointer leaves. The transform is written straight to the node — no re-render
 * per mouse move — and reduced motion flattens the whole effect in CSS.
 */
export function TiltCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const sheen = useRef<HTMLSpanElement>(null);

  const tip = (event: React.PointerEvent) => {
    const el = card.current;
    const glow = sheen.current;
    if (!el || !stage.current) return;
    const box = stage.current.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    // Pointer position within the card, -0.5 to 0.5 on each axis.
    const px = (event.clientX - box.left) / box.width - 0.5;
    const py = (event.clientY - box.top) / box.height - 0.5;
    el.style.transform = `rotateY(${px * TILT_DEG * 2}deg) rotateX(${
      -py * TILT_DEG * 2
    }deg) translateY(-2px)`;
    if (glow) {
      glow.style.setProperty("--gx", `${(px + 0.5) * 100}%`);
      glow.style.setProperty("--gy", `${(py + 0.5) * 100}%`);
    }
  };

  const settle = () => {
    if (card.current) card.current.style.transform = "";
  };

  return (
    // The handler sits on a div around the card, not on an interactive element:
    // the card inside keeps its own label, focus and input.
    <div
      ref={stage}
      className={`${styles.stage} ${className}`}
      onPointerMove={tip}
      onPointerLeave={settle}
    >
      <div ref={card} className={styles.card}>
        {children}
        <span ref={sheen} aria-hidden className={styles.sheen} />
      </div>
    </div>
  );
}
