"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  type ActivityEntry,
  activityRecord,
  matchActivity,
  saveActivity,
} from "@/chain/activity";
import type { ErValidator } from "@/chain/validators";
import { serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";

const log = logger.child({ scope: "activity" });

/** `storage` events only reach other tabs, so this tab tells its own readers. */
const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function snapshot(): string | null {
  try {
    return activityRecord(window.localStorage);
  } catch {
    return null;
  }
}

function save(match: string, entry: Omit<ActivityEntry, "id">): void {
  try {
    saveActivity(window.localStorage, match, entry);
  } catch (err) {
    // The transaction itself went through: a full or blocked store only costs the log line.
    log.warn("Could not save activity", { err: serializeError(err) });
    return;
  }
  for (const listener of listeners) listener();
}

/**
 * A timed log of the transactions this browser sent for one match, newest first. The
 * match room writes it and the proof page reads it.
 */
export function useActivity(match: string) {
  const record = useSyncExternalStore(subscribe, snapshot, () => null);
  const entries = useMemo(() => matchActivity(record, match), [record, match]);

  const track = useCallback(
    async (
      label: string,
      validator: ErValidator | null,
      send: () => Promise<string>,
      { listFailure = true }: { listFailure?: boolean } = {},
    ): Promise<string> => {
      const started = performance.now();
      const push = (signature: string | null, ok: boolean) =>
        save(match, {
          label,
          validator,
          signature,
          ms: Math.round(performance.now() - started),
          ok,
        });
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
    [match],
  );

  return { entries, track };
}
