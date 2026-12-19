"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";

const log = logger.child({ scope: "poll" });

export interface Polled<T> {
  readonly data: T | undefined;
  readonly error: unknown;
  readonly loading: boolean;
  readonly refresh: () => Promise<void>;
}

/**
 * Runs `load` now, whenever `key` changes, every `intervalMs` (0 = once) and on demand.
 * Results from a superseded key are dropped; a hidden tab pauses polling.
 */
export function usePoll<T>(
  key: string | null,
  load: () => Promise<T>,
  intervalMs = 0,
): Polled<T> {
  // Results are stored with the key they belong to, so a new key reads as "loading"
  // without resetting state inside an effect.
  const [result, setResult] = useState<{
    key: string;
    data?: T;
    error?: unknown;
  } | null>(null);
  const loadRef = useRef(load);
  const keyRef = useRef(key);

  useEffect(() => {
    loadRef.current = load;
  });

  const run = useCallback(async () => {
    const forKey = keyRef.current;
    if (forKey === null) return;
    try {
      const value = await loadRef.current();
      if (keyRef.current === forKey) setResult({ key: forKey, data: value });
    } catch (err) {
      if (keyRef.current === forKey)
        setResult((prev) => ({
          key: forKey,
          data: prev?.key === forKey ? prev.data : undefined,
          error: err,
        }));
      log.debug("Poll failed", { key: forKey, err: serializeError(err) });
    }
  }, []);

  useEffect(() => {
    keyRef.current = key;
    if (key === null) return;
    void run();
    if (intervalMs <= 0) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void run();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [key, intervalMs, run]);

  const current = result && result.key === key ? result : null;
  return {
    data: current?.data,
    error: current?.error,
    loading: key !== null && current === null,
    refresh: run,
  };
}
