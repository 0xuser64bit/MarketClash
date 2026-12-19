import type { ReactNode } from "react";

/**
 * A landing section laid out like a statement page: the heading and its argument in a
 * narrow left column, the evidence on the right, a hairline above.
 */
export function Section({
  id,
  eyebrow,
  title,
  lede,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lede: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-8 border-t border-line py-16 lg:py-24"
    >
      <div className="shell grid gap-10 lg:grid-cols-12 lg:gap-8">
        <header className="flex flex-col gap-4 lg:col-span-4 lg:pr-8">
          <p className="caps">{eyebrow}</p>
          <h2
            id={`${id}-title`}
            className="font-serif text-3xl leading-[1.1] tracking-[-0.01em] text-balance sm:text-4xl"
          >
            {title}
          </h2>
          <div className="max-w-prose leading-relaxed text-ink-2">{lede}</div>
        </header>
        <div className="lg:col-span-8">{children}</div>
      </div>
    </section>
  );
}
