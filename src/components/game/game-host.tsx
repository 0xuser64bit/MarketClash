"use client";

import { useEffect, useRef, useState } from "react";
import type { ArenaIntent, ArenaState } from "@/game/arena-state";
import type { CreateGameOptions, GameHandle } from "@/game/create-game";
import { Loader } from "@/components/site/loader";
import { serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import styles from "./game-host.module.css";

export type GameRuntimeLoader = () => Promise<{
  createGame: (options: CreateGameOptions) => GameHandle;
}>;

// Phaser touches `window` at import time and is large, so it is loaded only in the
// browser, after mount, as a separate chunk.
const loadGameRuntime: GameRuntimeLoader = () => import("@/game/create-game");

type HostStatus = "loading" | "running" | "failed";
type OverlayState = "loading" | "leaving" | "hidden";

/** Long enough for the loading card's exit animation to finish. */
const OVERLAY_EXIT_MS = 420;

const log = logger.child({ scope: "game-host" });

/**
 * Mounts the Phaser runtime into a div and disposes it on unmount. This component owns
 * the React <-> Phaser lifecycle only; it holds no game state.
 */
export function GameHost({
  loadRuntime = loadGameRuntime,
  state,
  onIntent,
  label = "Game",
}: {
  loadRuntime?: GameRuntimeLoader;
  /** What the arena shows; pushed to the runtime whenever it changes. */
  state?: ArenaState;
  onIntent?: (intent: ArenaIntent) => void;
  /** Accessible name of the canvas region. */
  label?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<GameHandle | undefined>(undefined);
  const stateRef = useRef(state);
  const intentRef = useRef(onIntent);
  const [status, setStatus] = useState<HostStatus>("loading");
  const [overlay, setOverlay] = useState<OverlayState>("loading");

  useEffect(() => {
    stateRef.current = state;
    intentRef.current = onIntent;
    if (state) handleRef.current?.setState(state);
  }, [state, onIntent]);

  useEffect(() => {
    if (overlay !== "leaving") return;
    const timer = window.setTimeout(
      () => setOverlay("hidden"),
      OVERLAY_EXIT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [overlay]);

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    // StrictMode and fast navigation can clean up before the runtime has loaded;
    // `disposed` guarantees no game is created after cleanup.
    let disposed = false;
    let handle: GameHandle | undefined;

    loadRuntime()
      .then(async ({ createGame }) => {
        if (disposed) return;
        handle = createGame({
          parent,
          onIntent: (intent) => intentRef.current?.(intent),
        });
        handleRef.current = handle;
        if (stateRef.current) handle.setState(stateRef.current);
        // Wait for the renderer to boot so the reveal shows the arena, not an empty well.
        await handle.ready;
        if (disposed) return;
        setStatus("running");
        setOverlay("leaving");
      })
      .catch((error: unknown) => {
        if (disposed) return;
        log.error("Game runtime failed to start", {
          err: serializeError(error),
        });
        setStatus("failed");
        setOverlay("hidden");
      });

    return () => {
      disposed = true;
      if (handleRef.current === handle) handleRef.current = undefined;
      void handle?.destroy();
    };
  }, [loadRuntime]);

  return (
    <div
      role="region"
      aria-label={label}
      className="relative aspect-[4/3] w-full overflow-hidden rounded-sm border border-line bg-sunken"
    >
      <div
        ref={containerRef}
        className={`${styles.canvas} ${status === "running" ? styles.canvasReady : ""} absolute inset-0`}
        data-testid="game-canvas-parent"
      />
      {overlay !== "hidden" && (
        <div
          aria-hidden={overlay === "leaving" ? true : undefined}
          className={`absolute inset-0 grid place-items-center bg-sunken ${
            overlay === "leaving" ? styles.overlayLeaving : ""
          }`}
        >
          <Loader
            layout="stacked"
            name
            label={status === "loading" ? "Setting up the arena…" : undefined}
          />
        </div>
      )}
      {status === "failed" && (
        <p
          role="alert"
          className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-ink-2"
        >
          The game failed to load. Reload the page to try again.
        </p>
      )}
    </div>
  );
}
