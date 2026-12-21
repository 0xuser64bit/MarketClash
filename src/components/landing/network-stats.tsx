"use client";

import { useConfig } from "@/components/hooks/use-chain";

/** Counters straight from the program's config account, set for the ink stage. */
export function NetworkStats() {
  const config = useConfig();
  const stats = [
    ["Matches created", config.data?.matchesCreated.toString()],
    ["Cards minted", config.data?.cardsMinted.toString()],
    [
      "Rollups live",
      config.data ? String(config.data.allowedValidators.length) : undefined,
    ],
  ];
  return (
    <dl className="grid grid-cols-3 border-y border-paper/12">
      {stats.map(([label, value], i) => (
        <div
          key={label}
          className={`flex flex-col gap-1.5 py-4 ${i === 0 ? "" : "border-l border-paper/12 pl-4 sm:pl-6"}`}
        >
          <dt className="caps text-paper/45">{label}</dt>
          <dd className="figure text-3xl text-paper sm:text-4xl">
            {value ?? <span className="text-paper/35">—</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
