import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ArenaState } from "@/game/arena-state";
import type { CreateGameOptions, GameHandle } from "@/game/create-game";
import { GameHost, type GameRuntimeLoader, STALL_MS } from "./game-host";

function fakeRuntime(ready: Promise<void> = Promise.resolve()) {
  const destroy = vi.fn(() => Promise.resolve());
  const setState = vi.fn();
  const createGame = vi.fn<(options: CreateGameOptions) => GameHandle>(
    () =>
      ({
        destroy,
        setState,
        ready,
      }) as unknown as GameHandle,
  );
  const loadRuntime: GameRuntimeLoader = () => Promise.resolve({ createGame });
  return { createGame, destroy, setState, loadRuntime };
}

afterEach(() => vi.useRealTimers());

describe("GameHost", () => {
  it("creates the game inside its container and destroys it on unmount", async () => {
    const { createGame, destroy, loadRuntime } = fakeRuntime();
    const { unmount } = render(<GameHost loadRuntime={loadRuntime} />);

    await waitFor(() => expect(createGame).toHaveBeenCalledTimes(1));
    expect(createGame).toHaveBeenCalledWith(
      expect.objectContaining({
        parent: screen.getByTestId("game-canvas-parent"),
      }),
    );
    await waitFor(() =>
      expect(
        screen.queryByText("Setting up the arena…"),
      ).not.toBeInTheDocument(),
    );

    unmount();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("shows the full-page loader until the renderer is ready, then clears it", async () => {
    let boot: () => void = () => {};
    const ready = new Promise<void>((resolve) => (boot = resolve));
    const { createGame, loadRuntime } = fakeRuntime(ready);
    render(<GameHost loadRuntime={loadRuntime} />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "Setting up the arena…",
    );
    await waitFor(() => expect(createGame).toHaveBeenCalledTimes(1));
    expect(screen.getByText("Setting up the arena…")).toBeInTheDocument();

    boot();
    await waitFor(() =>
      expect(
        screen.queryByText("Setting up the arena…"),
      ).not.toBeInTheDocument(),
    );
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

  it("offers a reload when the runtime never arrives", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const onReload = vi.fn();
    render(
      <GameHost
        loadRuntime={() => new Promise(() => {})}
        onReload={onReload}
      />,
    );

    await act(() => vi.advanceTimersByTimeAsync(STALL_MS - 1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The board is taking too long to load.",
    );
    expect(screen.queryByText("Setting up the arena…")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reload the page" }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it("clears the notice if the board finishes late", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let boot: () => void = () => {};
    const { destroy, loadRuntime } = fakeRuntime(
      new Promise<void>((resolve) => (boot = resolve)),
    );
    render(<GameHost loadRuntime={loadRuntime} />);
    await act(() => vi.advanceTimersByTimeAsync(STALL_MS));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    await act(async () => boot());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(destroy).not.toHaveBeenCalled();
  });

  it("never shows the notice once the board is up", async () => {
    vi.useFakeTimers();
    const { loadRuntime } = fakeRuntime();
    render(<GameHost loadRuntime={loadRuntime} />);
    await act(() => vi.advanceTimersByTimeAsync(STALL_MS * 2));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("pushes state to the runtime and forwards intents to the latest handler", async () => {
    const { createGame, setState, loadRuntime } = fakeRuntime();
    const first = { title: "one" } as unknown as ArenaState;
    const second = { title: "two" } as unknown as ArenaState;
    const onIntent = vi.fn();
    const { rerender } = render(
      <GameHost loadRuntime={loadRuntime} state={first} onIntent={() => {}} />,
    );
    await waitFor(() => expect(setState).toHaveBeenCalledWith(first));

    rerender(
      <GameHost loadRuntime={loadRuntime} state={second} onIntent={onIntent} />,
    );
    expect(setState).toHaveBeenLastCalledWith(second);

    const options = createGame.mock.calls[0]?.[0];
    options?.onIntent?.({ type: "select-card", index: 2 });
    expect(onIntent).toHaveBeenCalledWith({ type: "select-card", index: 2 });
  });
});
