import type { ButtonHTMLAttributes } from "react";

/**
 * Ink is the primary action: a solid dark mark on the white desk, flipped to paper when
 * it sits on ink. Everything else is drawn in hairlines. Each variant has a pressed
 * state that sinks toward the desk, which is the only press feedback on touch.
 */
const VARIANTS = {
  primary:
    "bg-action text-action-ink hover:bg-action-hover active:bg-action/85 disabled:bg-action/35 disabled:text-action-ink/80",
  inverse:
    "bg-paper text-ink hover:bg-paper-bright active:bg-paper/80 disabled:bg-paper/25 disabled:text-paper/50",
  secondary:
    "border border-line-strong text-ink hover:border-ink-3 hover:bg-raised active:bg-sunken",
  quiet: "text-ink-2 hover:bg-raised hover:text-ink active:bg-sunken",
  danger: "border border-loss/45 text-loss hover:bg-loss/10 active:bg-loss/20",
} as const;

const SIZES = {
  sm: "h-8 px-3 text-[0.8125rem]",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-[0.9375rem]",
} as const;

export type ButtonVariant = keyof typeof VARIANTS;
export type ButtonSize = keyof typeof SIZES;

export function buttonClass(
  variant: ButtonVariant = "primary",
  extra = "",
  size: ButtonSize = "md",
): string {
  return `inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,transform] duration-150 ease-out active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 ${SIZES[size]} ${VARIANTS[variant]} ${extra}`;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      type={type}
      className={buttonClass(variant, className, size)}
      {...props}
    />
  );
}
