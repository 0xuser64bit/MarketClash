// @vitest-environment node
import { Connection, SYSVAR_CLOCK_PUBKEY } from "@solana/web3.js";
import { describe, expect, it, vi } from "vitest";
import {
  BlockhashCache,
  assertTestCluster,
  chainTime,
  clockOffset,
  erConnection,
  nearestValidator,
} from "./connections";
import { DEFAULT_VALIDATOR, ER_VALIDATORS } from "./validators";

describe("BlockhashCache", () => {
  it("reuses a fresh blockhash and shares one in-flight request", async () => {
    const connection = new Connection("http://127.0.0.1:1");
    let n = 0;
    const fetch = vi
      .spyOn(connection, "getLatestBlockhash")
      .mockImplementation(() =>
        Promise.resolve({ blockhash: `h${++n}`, lastValidBlockHeight: n }),
      );
    let clock = 0;
    const cache = new BlockhashCache(connection, 2_000, () => clock);

    const [a, b] = await Promise.all([cache.get(), cache.get()]);
    expect(a.blockhash).toBe("h1");
    expect(b.blockhash).toBe("h1");
    clock = 1_999;
    expect((await cache.get()).blockhash).toBe("h1");
    clock = 2_000;
    expect((await cache.get()).blockhash).toBe("h2");
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("chainTime", () => {
  it("reads unix_timestamp from the Clock sysvar", async () => {
    const connection = new Connection("http://127.0.0.1:1");
    const data = Buffer.alloc(40);
    data.writeBigInt64LE(1_766_100_000n, 32);
    const spy = vi.spyOn(connection, "getAccountInfo").mockResolvedValue({
      data,
      owner: SYSVAR_CLOCK_PUBKEY,
      executable: false,
      lamports: 1,
    });
    await expect(chainTime(connection)).resolves.toBe(1_766_100_000);
    expect(spy.mock.calls[0]?.[0].equals(SYSVAR_CLOCK_PUBKEY)).toBe(true);
  });
});

describe("clockOffset", () => {
  it("compares chain time with the midpoint of the round trip", async () => {
    const connection = new Connection("http://127.0.0.1:1");
    const data = Buffer.alloc(40);
    data.writeBigInt64LE(1_000n, 32);
    vi.spyOn(connection, "getAccountInfo").mockResolvedValue({
      data,
      owner: SYSVAR_CLOCK_PUBKEY,
      executable: false,
      lamports: 1,
    });
    const times = [990_000, 992_000];
    // Local midpoint is 991 s, chain says 1000 s: the chain runs 9 s ahead.
    await expect(
      clockOffset(connection, () => times.shift() ?? 0),
    ).resolves.toBe(9);
  });
});

describe("nearestValidator", () => {
  it("picks the fastest reachable validator and reports latencies", async () => {
    const delays: Record<string, number> = { us: 30, eu: 5, asia: 15 };
    for (const v of ER_VALIDATORS) {
      const connection = erConnection(v);
      vi.spyOn(connection, "getSlot").mockImplementation(
        () =>
          new Promise((resolve) => setTimeout(() => resolve(1), delays[v.id])),
      );
    }
    const { validator, latencies } = await nearestValidator();
    expect(validator.id).toBe("eu");
    expect(Object.keys(latencies).sort()).toEqual(["asia", "eu", "us"]);
  });

  it("falls back to the default when every validator fails", async () => {
    for (const v of ER_VALIDATORS) {
      vi.spyOn(erConnection(v), "getSlot").mockRejectedValue(new Error("down"));
    }
    expect((await nearestValidator()).validator.id).toBe("us");
  });

  it("times out a validator that never answers", async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(erConnection(DEFAULT_VALIDATOR), "getSlot").mockReturnValue(
        new Promise(() => {}),
      );
      const pending = nearestValidator([DEFAULT_VALIDATOR]);
      await vi.advanceTimersByTimeAsync(5_000);
      const { validator, latencies } = await pending;
      expect(validator.id).toBe("us");
      expect(latencies.us).toBe(Number.POSITIVE_INFINITY);
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns the default with no latencies when no validator is allowed", async () => {
    await expect(nearestValidator([])).resolves.toEqual({
      validator: expect.objectContaining({ id: "us" }),
      latencies: {},
    });
  });
});

describe("assertTestCluster", () => {
  const serving = (genesis: string) =>
    ({
      getGenesisHash: () => Promise.resolve(genesis),
    }) as unknown as Connection;
  const devnet = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

  it("accepts devnet by genesis hash", async () => {
    await expect(
      assertTestCluster(serving(devnet), "devnet"),
    ).resolves.toBeUndefined();
  });

  it("rejects an endpoint that serves another cluster, whatever the label", async () => {
    await expect(
      assertTestCluster(
        serving("5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d"),
        "devnet",
      ),
    ).rejects.toMatchObject({ code: "INVALID_CONFIGURATION" });
    await expect(
      assertTestCluster(serving(devnet), "mainnet-beta"),
    ).rejects.toMatchObject({ code: "INVALID_CONFIGURATION" });
  });
});
