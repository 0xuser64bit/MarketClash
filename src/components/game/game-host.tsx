"use client";

import { useEffect, useRef, useState } from "react";
import type { CreateGameOptions, GameHandle } from "@/game/create-game";
import { serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";

export type GameRuntimeLoader = () => Promise<{
  createGame: (options: CreateGameOptions) => GameHandle;
}>;

// Phaser touches `window` at import time and is large, so it is loaded only in the
// browser, after mount, as a separate chunk.
const loadGameRuntime: GameRuntimeLoader = () => import("@/game/create-game");

type HostStatus = "loading" | "running" | "failed";

const log = logger.child({ scope: "game-host" });

/**
 * Mounts the Phaser runtime into a div and disposes it on unmount. This component owns
 * the React <-> Phaser lifecycle only; it holds no game state.
 */
export function GameHost({
  loadRuntime = loadGameRuntime,
}: {
  loadRuntime?: GameRuntimeLoader;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<HostStatus>("loading");

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    // StrictMode and fast navigation can clean up before the runtime has loaded;
    // `disposed` guarantees no game is created after cleanup.
    let disposed = false;
    let handle: GameHandle | undefined;

    loadRuntime()
      .then(({ createGame }) => {
        if (disposed) return;
        handle = createGame({ parent });
        setStatus("running");
      })
      .catch((error: unknown) => {
        if (disposed) return;
        log.error("Game runtime failed to start", {
          err: serializeError(error),
        });
        setStatus("failed");
      });

    return () => {
      disposed = true;
      void handle?.destroy();
    };
  }, [loadRuntime]);

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-background">
      <div
        ref={containerRef}
        className="absolute inset-0"
        data-testid="game-canvas-parent"
      />
      {status === "loading" && (
        <p
          className="absolute inset-0 grid place-items-center text-foreground/60"
          aria-live="polite"
        >
          Loading game…
        </p>
      )}
      {status === "failed" && (
        <p
          role="alert"
          className="absolute inset-0 grid place-items-center text-foreground/80"
        >
          The game failed to load. Reload the page to try again.
        </p>
      )}
    </div>
  );
}
