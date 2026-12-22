"use client";

import { useEffect, useRef, useState } from "react";
import type { ArenaIntent, ArenaState } from "@/game/arena-state";
import type { CreateGameOptions, GameHandle } from "@/game/create-game";
import { PageLoader } from "@/components/site/page-loader";
import { Button } from "@/components/ui/button";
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

/**
 * How long the board may take before the player is told and offered a reload. Longer than
 * the runtime's own download retries, so it only shows when those cannot help (the game
 * chunk itself never arrives, or the renderer never starts).
 */
export const STALL_MS = 12_000;

const reloadPage = () => window.location.reload();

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
  onReload = reloadPage,
}: {
  loadRuntime?: GameRuntimeLoader;
  /** What the arena shows; pushed to the runtime whenever it changes. */
  state?: ArenaState;
  onIntent?: (intent: ArenaIntent) => void;
  /** Accessible name of the canvas region. */
  label?: string;
  /** Starts over. A full reload: a module request that hangs cannot be asked for again. */
  onReload?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<GameHandle | undefined>(undefined);
  const stateRef = useRef(state);
  const intentRef = useRef(onIntent);
  const [status, setStatus] = useState<HostStatus>("loading");
  const [overlay, setOverlay] = useState<OverlayState>("loading");
  const [stalled, setStalled] = useState(false);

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

  // The runtime keeps loading behind the notice: if it does finish, the board takes over.
  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setTimeout(() => {
      log.warn("Game runtime is slow to start", { afterMs: STALL_MS });
      setStalled(true);
    }, STALL_MS);
    return () => window.clearTimeout(timer);
  }, [status]);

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

  const problem =
    status === "failed"
      ? "The game failed to load."
      : status === "loading" && stalled
        ? "The board is taking too long to load."
        : null;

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
      {overlay !== "hidden" && problem === null && (
        <PageLoader
          label={status === "loading" ? "Setting up the arena…" : undefined}
          leaving={overlay === "leaving"}
        />
      )}
      {problem && (
        <div
          role="alert"
          className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center"
        >
          <p className="max-w-xs text-sm leading-relaxed text-ink-2">
            {problem} Reloading keeps your seat and any move you locked in.
          </p>
          <Button variant="secondary" onClick={onReload}>
            Reload the page
          </Button>
        </div>
      )}
    </div>
  );
}
