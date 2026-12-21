"use client";

import { useEffect, useState } from "react";
import styles from "./celebration.module.css";

export type CelebrationOutcome = "win" | "loss" | "draw" | "voided";

/** How long the field plays before it fades, then how long the fade runs. */
const FIELD_MS = 5_600;
const FADE_MS = 700;

function hashSeed(text: string): number {
  let h = 2_166_136_261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16_777_619);
  }
  return h >>> 0;
}

/** A deterministic PRNG: one match's weather is the same on every screen. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export interface Piece {
  /** Horizontal start, percent of the viewport width. */
  readonly left: number;
  readonly delay: number;
  readonly duration: number;
  /** Sideways drift over the fall, px. */
  readonly drift: number;
  readonly spin: number;
  readonly size: number;
  readonly color: string;
  /** A ticker tick (a loss) rather than a paper scrap (a win). */
  readonly slim: boolean;
}

/* The desk palette only: gain and gold and paper for a win, ink and loss for the rain. */
const WIN_COLORS = ["#147a4a", "#8f6210", "#d6cbb3", "#1b1915"] as const;
const LOSS_COLORS = ["#6f695f", "#c0392b", "#c9c3b7"] as const;

/** The pieces of one match's weather, derived from the match address alone. */
export function pieces(seedKey: string, outcome: "win" | "loss"): Piece[] {
  const rand = mulberry32(hashSeed(seedKey));
  const win = outcome === "win";
  const palette = win ? WIN_COLORS : LOSS_COLORS;
  const count = win ? 72 : 42;
  return Array.from({ length: count }, (_, i) => ({
    left: rand() * 100,
    delay: rand() * (win ? 0.9 : 1.6),
    duration: win ? 2.6 + rand() * 1.6 : 3.4 + rand() * 2.2,
    drift: (rand() - 0.5) * (win ? 320 : 120),
    spin: (rand() - 0.5) * (win ? 720 : 90),
    size: win ? 6 + rand() * 7 : 1.5 + rand() * 1.5,
    color: palette[i % palette.length] as string,
    slim: !win,
  }));
}

/**
 * The weather at the final whistle: printed-paper confetti for a win, a sparse
 * ticker drizzle for a loss, nothing for a draw or a void. It plays once over the
 * room, fades and leaves. Reduced motion sees none of it.
 */
export function Celebration({
  outcome,
  seedKey,
}: {
  outcome: CelebrationOutcome;
  /** The match address: the weather is deterministic per match. */
  seedKey: string;
}) {
  const plays = outcome === "win" || outcome === "loss";
  const [stage, setStage] = useState<"playing" | "fading" | "gone">("playing");
  useEffect(() => {
    if (!plays) return;
    const fade = window.setTimeout(() => setStage("fading"), FIELD_MS);
    const gone = window.setTimeout(() => setStage("gone"), FIELD_MS + FADE_MS);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(gone);
    };
  }, [plays]);

  if (!plays || stage === "gone") return null;
  return (
    <div
      aria-hidden
      data-testid="celebration"
      className={`${styles.field} ${stage === "fading" ? styles.fade : ""}`}
    >
      {pieces(seedKey, outcome).map((p, i) => (
        <span
          key={i}
          className={p.slim ? styles.tick : styles.scrap}
          style={
            {
              left: `${p.left}%`,
              width: p.size,
              height: p.slim ? p.size * 8 : p.size * 1.5,
              background: p.color,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              "--drift": `${p.drift}px`,
              "--spin": `${p.spin}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
