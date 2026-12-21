import { Keypair, type PublicKey } from "@solana/web3.js";
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MatchView } from "@/chain/client";
import { decodeMatch, locateMatch } from "@/chain/client";
import { useMatch } from "./use-match";

const chain = vi.hoisted(() => ({
  erReads: 0,
  erListeners: 0,
}));

vi.mock("@/components/hooks/use-chain", () => ({
  useProgram: () => ({}),
}));
vi.mock("@/chain/client", () => ({
  locateMatch: vi.fn(),
  decodeMatch: vi.fn(),
}));
vi.mock("@/chain/connections", () => ({
  baseConnection: () => ({}),
  erConnection: () => ({
    getAccountInfo: () => {
      chain.erReads += 1;
      return Promise.resolve(null);
    },
    onAccountChange: () => {
      chain.erListeners += 1;
      return 1;
    },
    removeAccountChangeListener: () => Promise.resolve(),
  }),
  clockOffset: () => Promise.resolve(0),
}));
vi.mock("@/chain/oracle", () => ({ fetchPrices: () => Promise.resolve([]) }));
vi.mock("@/chain/program", () => ({
  PROGRAM_ID: Keypair.generate().publicKey,
}));

beforeEach(() => {
  chain.erReads = 0;
  chain.erListeners = 0;
  vi.mocked(locateMatch).mockReset();
  vi.mocked(decodeMatch).mockReset();
});

const fakeMatch = (address: PublicKey) => ({ address }) as MatchView;

describe("useMatch", () => {
  it("shows a missing match instead of hanging when account data is not a match", async () => {
    const address = Keypair.generate().publicKey;
    vi.mocked(locateMatch).mockResolvedValue({
      location: "base",
      data: Buffer.from([1, 2, 3]),
    });
    vi.mocked(decodeMatch).mockImplementation(() => {
      throw new Error("Not a market_clash match account");
    });

    const { result } = renderHook(() => useMatch(address));
    await waitFor(() => expect(result.current.location).toBe("missing"));
    expect(result.current.match).toBeNull();
  });

  it("drops the previous match immediately when the address changes", async () => {
    const first = Keypair.generate().publicKey;
    const second = Keypair.generate().publicKey;
    vi.mocked(locateMatch).mockImplementation((_connection, address) =>
      address.equals(first)
        ? Promise.resolve({
            location: "base",
            data: Buffer.from([1]),
          })
        : new Promise(() => {}),
    );
    vi.mocked(decodeMatch).mockImplementation(
      (_program, address) => fakeMatch(address) as MatchView,
    );

    const { result, rerender } = renderHook(
      ({ address }) => useMatch(address),
      { initialProps: { address: first } },
    );
    await waitFor(() =>
      expect(result.current.match?.address.equals(first)).toBe(true),
    );

    rerender({ address: second });
    expect(result.current.match).toBeNull();
    expect(result.current.location).toBe("loading");
  });

  it("refreshes on demand so a confirmed settlement appears immediately", async () => {
    const address = Keypair.generate().publicKey;
    let settled = false;
    vi.mocked(locateMatch).mockResolvedValue({
      location: "base",
      data: Buffer.from([1]),
    });
    vi.mocked(decodeMatch).mockImplementation(
      (_program, matchAddress) =>
        ({ address: matchAddress, status: "finished", settled }) as MatchView,
    );

    const { result } = renderHook(() => useMatch(address));
    await waitFor(() => expect(result.current.match?.settled).toBe(false));
    settled = true;
    await result.current.refresh();
    await waitFor(() => expect(result.current.match?.settled).toBe(true));
  });

  it("waits for a finished match to land on Solana before resolving", async () => {
    const address = Keypair.generate().publicKey;
    let landed = false;
    vi.mocked(locateMatch).mockImplementation(() =>
      Promise.resolve(
        landed
          ? { location: "base", data: Buffer.from([1]) }
          : { location: "delegated", data: null },
      ),
    );
    vi.mocked(decodeMatch).mockImplementation(
      (_program, a) => ({ ...fakeMatch(a), settled: false }) as MatchView,
    );

    const { result } = renderHook(() => useMatch(address));
    let resolved: MatchView | null = null;
    void result.current.untilOnBase().then((m) => {
      resolved = m;
    });
    await new Promise((r) => setTimeout(r, 500));
    expect(resolved).toBeNull();

    landed = true;
    await waitFor(() => expect(resolved).not.toBeNull());
    expect(resolved!.address.equals(address)).toBe(true);
  });
});
