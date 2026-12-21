"use client";

import { useState, type CSSProperties } from "react";
import { CardImage } from "@/components/cards/card-image";
import { RARITIES, REWARD_ODDS, asset, rarity } from "@/lib/rules";
import styles from "./card-showcase.module.css";

const SHOWN_ASSET = 0;
const ODDS_FILL = ["bg-line-strong", "bg-ink-3", "bg-ink", "bg-gold"] as const;

/**
 * The four printing grades of one asset, fanned in 3D like a specimen sheet. The
 * grade buttons below the fan (and hovering or tapping a card) bring a grade
 * forward; the ledger beside it shows the real leverage, stop-loss and reward odds.
 */
export function CardShowcase() {
  const [active, setActive] = useState(3);
  const r = rarity(active);
  const a = asset(SHOWN_ASSET);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-center lg:gap-14">
      <div className="flex min-w-0 flex-col gap-3">
        <div className={styles.fan} aria-hidden>
          {RARITIES.map((grade) => {
            const offset = grade.index - active;
            const distance = Math.abs(offset);
            const style: CSSProperties = {
              transform: `translate(-50%, -50%) translateX(${offset * 25}%) translateZ(${-distance * 68}px) rotateY(${offset * -13}deg) scale(${1 - distance * 0.06})`,
              opacity: 1 - distance * 0.2,
              zIndex: 10 - distance,
            };
            return (
              <div
                key={grade.index}
                onClick={() => setActive(grade.index)}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") setActive(grade.index);
                }}
                style={style}
                className={`${styles.cardBtn} ${
                  grade.index === active ? styles.active : ""
                }`}
              >
                <span className={styles.cardFace}>
                  <CardImage
                    assetIndex={SHOWN_ASSET}
                    rarityIndex={grade.index}
                    width={240}
                    decorative
                    className="w-full rounded-card"
                  />
                </span>
              </div>
            );
          })}
        </div>

        <div className={styles.tabs} role="group" aria-label="Printing grade">
          {RARITIES.map((grade) => (
            <button
              key={grade.index}
              type="button"
              aria-pressed={grade.index === active}
              onClick={() => setActive(grade.index)}
              onFocus={() => setActive(grade.index)}
              className={`${styles.tab} ${
                grade.index === active ? styles.tabActive : ""
              }`}
            >
              {grade.name}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.ledger}>
        <header className={styles.ledgerHead}>
          <div>
            <p className="caps">Printing grade</p>
            <h3
              className={styles.gradeName}
              style={{ color: r.color }}
              aria-live="polite"
            >
              {r.name}
            </h3>
          </div>
          <p className={styles.assetName}>{a.name}</p>
        </header>

        <dl className={styles.stats}>
          <div className={styles.leadStat}>
            <dt className="caps">Leverage</dt>
            <dd className={`figure ${styles.leverage}`}>{r.leverage}×</dd>
          </div>
          <div className={styles.stat}>
            <dt className="caps">Stop-loss</dt>
            <dd className="figure text-2xl text-ink">
              ${(r.stopLossCents / 100).toLocaleString("en-US")}
            </dd>
          </div>
          <div className={styles.stat}>
            <dt className="caps">Reward odds</dt>
            <dd className="figure text-2xl text-ink">
              {REWARD_ODDS[r.index]}%
            </dd>
          </div>
        </dl>

        <figure className={styles.odds}>
          <div aria-hidden className="flex h-1.5 overflow-hidden rounded-xs">
            {REWARD_ODDS.map((odds, i) => (
              <span
                key={i}
                className={`${ODDS_FILL[i]} ${i === active ? styles.oddsOn : styles.oddsOff}`}
                style={{ width: `${odds}%` }}
              />
            ))}
          </div>
          <figcaption className="flex items-baseline justify-between gap-3 text-xs leading-relaxed text-ink-3">
            <span>Chance a won reward card prints {r.name.toLowerCase()}.</span>
            <span className="figure shrink-0 text-ink-2">
              {REWARD_ODDS.join(" / ")}%
            </span>
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
