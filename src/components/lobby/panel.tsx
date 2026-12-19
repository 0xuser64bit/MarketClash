"use client";

import { userMessage } from "@/components/hooks/use-chain";

/** A titled lobby section. */
export function Panel({
  title,
  children,
  actions,
}: {
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section
      className="rounded-2xl border border-white/10 bg-[#11151d] p-5"
      aria-label={title}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-red-300">
      {userMessage(error)}
    </p>
  );
}
