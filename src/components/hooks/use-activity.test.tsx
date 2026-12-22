import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useActivity } from "./use-activity";

const SIGNATURE = "5".repeat(88);

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("useActivity", () => {
  it("shows the proof page what the match room sent, after the room is gone", async () => {
    const room = renderHook(() => useActivity("match-a"));
    await act(() =>
      room.result.current.track("Commit round 1", null, async () => SIGNATURE),
    );
    room.unmount();

    const proof = renderHook(() => useActivity("match-a"));
    expect(proof.result.current.entries).toMatchObject([
      { label: "Commit round 1", signature: SIGNATURE, ok: true },
    ]);
    const other = renderHook(() => useActivity("match-b"));
    expect(other.result.current.entries).toEqual([]);
  });

  it("updates an open proof page when a transaction from the room lands late", async () => {
    let land: (signature: string) => void = () => {};
    const room = renderHook(() => useActivity("match-a"));
    const sent = room.result.current.track(
      "Reveal round 1",
      null,
      () => new Promise<string>((resolve) => (land = resolve)),
    );
    room.unmount();
    const proof = renderHook(() => useActivity("match-a"));
    expect(proof.result.current.entries).toEqual([]);
    await act(async () => {
      land(SIGNATURE);
      await sent;
    });
    expect(proof.result.current.entries).toHaveLength(1);
  });

  it("lists a failure unless it is an expected lost race", async () => {
    const { result } = renderHook(() => useActivity("match-a"));
    const fail = () => Promise.reject(new Error("no"));
    await act(async () => {
      await expect(
        result.current.track("Settle", null, fail),
      ).rejects.toThrow();
      await expect(
        result.current.track("Crank", null, fail, { listFailure: false }),
      ).rejects.toThrow();
    });
    expect(result.current.entries).toMatchObject([
      { label: "Settle", ok: false, signature: null },
    ]);
  });

  it("still returns the signature when storage is full", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const { result } = renderHook(() => useActivity("match-a"));
    await expect(
      result.current.track("Commit round 1", null, async () => SIGNATURE),
    ).resolves.toBe(SIGNATURE);
  });
});
