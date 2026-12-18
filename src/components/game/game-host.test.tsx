import { render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { GameHandle } from "@/game/create-game";
import { GameHost, type GameRuntimeLoader } from "./game-host";

function fakeRuntime() {
  const destroy = vi.fn(() => Promise.resolve());
  const createGame = vi.fn(
    () => ({ destroy, ready: Promise.resolve() }) as unknown as GameHandle,
  );
  const loadRuntime: GameRuntimeLoader = () => Promise.resolve({ createGame });
  return { createGame, destroy, loadRuntime };
}

describe("GameHost", () => {
  it("creates the game inside its container and destroys it on unmount", async () => {
    const { createGame, destroy, loadRuntime } = fakeRuntime();
    const { unmount } = render(<GameHost loadRuntime={loadRuntime} />);

    await waitFor(() => expect(createGame).toHaveBeenCalledTimes(1));
    expect(createGame).toHaveBeenCalledWith({
      parent: screen.getByTestId("game-canvas-parent"),
    });
    expect(screen.queryByText("Loading game…")).not.toBeInTheDocument();

    unmount();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("creates exactly one game under StrictMode's mount/unmount/mount", async () => {
    const { createGame, destroy, loadRuntime } = fakeRuntime();
    const { unmount } = render(
      <StrictMode>
        <GameHost loadRuntime={loadRuntime} />
      </StrictMode>,
    );

    await waitFor(() => expect(createGame).toHaveBeenCalledTimes(1));
    expect(destroy).not.toHaveBeenCalled();

    unmount();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("never creates a game if unmounted before the runtime loads", async () => {
    const { createGame, loadRuntime } = fakeRuntime();
    let resolveLoad: () => void = () => {};
    const gate = new Promise<void>((resolve) => (resolveLoad = resolve));
    const slowLoad: GameRuntimeLoader = () => gate.then(loadRuntime);

    const { unmount } = render(<GameHost loadRuntime={slowLoad} />);
    unmount();
    resolveLoad();
    await gate;
    await Promise.resolve();

    expect(createGame).not.toHaveBeenCalled();
  });

  it("reports a runtime that fails to load", async () => {
    // The browser log sink writes error records to console.error.
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    render(
      <GameHost
        loadRuntime={() => Promise.reject(new Error("chunk load failed"))}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The game failed to load.",
    );
    expect(consoleError).toHaveBeenCalledWith(
      "Game runtime failed to start",
      expect.objectContaining({ scope: "game-host", level: "error" }),
    );
  });
});
