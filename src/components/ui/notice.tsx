import type { ReactNode } from "react";

const TONES = {
  /** Needs the player's attention before they can go on (gold). */
  attention: "border-gold",
  /** Something failed (loss red). */
  error: "border-loss",
  /** Context worth reading (ink). */
  info: "border-ink-3",
} as const;

/**
 * A short message set against a coloured rule on its left, with optional actions. Used
 * for states the player should act on, not for decoration.
 */
export function Notice({
  tone = "info",
  title,
  children,
  actions,
}: {
  tone?: keyof typeof TONES;
  title?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={`flex flex-col gap-3 border-l-2 bg-raised py-3 pr-4 pl-4 sm:flex-row sm:items-center sm:justify-between ${TONES[tone]}`}
    >
      <div className="flex flex-col gap-1 text-sm leading-relaxed">
        {title && <p className="font-medium text-ink">{title}</p>}
        <div className="text-ink-2">{children}</div>
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {actions}
        </div>
      )}
    </div>
  );
}
