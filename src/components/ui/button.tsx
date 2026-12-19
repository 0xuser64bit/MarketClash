import type { ButtonHTMLAttributes } from "react";

const VARIANTS = {
  primary:
    "bg-violet-500 text-white hover:bg-violet-400 focus-visible:outline-violet-300 disabled:bg-violet-500/40",
  secondary:
    "border border-white/15 bg-white/5 text-foreground hover:bg-white/10 focus-visible:outline-violet-400",
  danger:
    "border border-red-400/30 bg-red-500/10 text-red-200 hover:bg-red-500/20 focus-visible:outline-red-300",
  long: "bg-emerald-500 text-emerald-950 hover:bg-emerald-400 focus-visible:outline-emerald-200",
  short:
    "bg-rose-500 text-white hover:bg-rose-400 focus-visible:outline-rose-200",
} as const;

export type ButtonVariant = keyof typeof VARIANTS;

export function buttonClass(
  variant: ButtonVariant = "primary",
  extra = "",
): string {
  return `inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${extra}`;
}

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={buttonClass(variant, className)}
      {...props}
    />
  );
}
