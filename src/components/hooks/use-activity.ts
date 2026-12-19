"use client";

import { useCallback, useState } from "react";
import type { ErValidator } from "@/chain/validators";
import { serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";

const log = logger.child({ scope: "activity" });

export interface ActivityEntry {
  readonly id: number;
  readonly label: string;
  /** null = Solana devnet; otherwise the ER validator the transaction ran on. */
  readonly validator: ErValidator | null;
  readonly signature: string | null;
  readonly ms: number;
  readonly ok: boolean;
}

let nextId = 1;

/** A timed log of the transactions a page sent, newest first, for the proof panel. */
export function useActivity(limit = 30) {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);

  const track = useCallback(
    async (
      label: string,
      validator: ErValidator | null,
      send: () => Promise<string>,
      { listFailure = true }: { listFailure?: boolean } = {},
    ): Promise<string> => {
      const started = performance.now();
      const push = (signature: string | null, ok: boolean) => {
        const entry: ActivityEntry = {
          id: nextId++,
          label,
          validator,
          signature,
          ms: Math.round(performance.now() - started),
          ok,
        };
        setEntries((prev) => [entry, ...prev].slice(0, limit));
      };
      try {
        const signature = await send();
        push(signature, true);
        return signature;
      } catch (err) {
        if (listFailure) {
          push(null, false);
          log.warn("Transaction failed", { label, err: serializeError(err) });
        } else {
          log.debug("Transaction failed", { label, err: serializeError(err) });
        }
        throw err;
      }
    },
    [limit],
  );

  return { entries, track };
}
