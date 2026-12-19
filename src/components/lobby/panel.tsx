"use client";

import { useId } from "react";
import { userMessage } from "@/components/hooks/use-chain";

/** A titled lobby section: a serif heading on a hairline, no box around it. */
export function Panel({
  title,
  children,
  actions,
}: {
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5">
      <header className="flex items-baseline justify-between gap-3 border-b border-line pb-3">
        <h2 id={id} className="font-serif text-2xl leading-tight text-ink">
          {title}
        </h2>
        {actions}
      </header>
      {children}
    </section>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm leading-relaxed text-loss">
      {userMessage(error)}
    </p>
  );
}
