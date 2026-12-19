"use client";

import { useConfig } from "@/components/hooks/use-chain";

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
    <dl className="grid grid-cols-3 gap-3">
      {stats.map(([label, value]) => (
        <div
          key={label}
          className="rounded-xl border border-white/10 px-4 py-3"
        >
          <dt className="text-xs text-foreground/50">{label}</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums">
            {value ?? "…"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
