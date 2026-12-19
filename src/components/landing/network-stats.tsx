"use client";

import { useConfig } from "@/components/hooks/use-chain";

/** Counters straight from the program's config account. */
export function NetworkStats() {
  const config = useConfig();
  const stats = [
    ["Matches created", config.data?.matchesCreated.toString()],
    ["Cards minted", config.data?.cardsMinted.toString()],
    [
      "Ephemeral Rollups",
      config.data ? String(config.data.allowedValidators.length) : undefined,
    ],
  ];
  return (
    <dl className="grid grid-cols-3 gap-px bg-line">
      {stats.map(([label, value]) => (
        <div
          key={label}
          className="flex flex-col gap-1 bg-ground py-4 pl-4 first:pl-0"
        >
          <dt className="caps">{label}</dt>
          <dd className="figure text-3xl text-ink">
            {value ?? <span className="text-ink-3">—</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
