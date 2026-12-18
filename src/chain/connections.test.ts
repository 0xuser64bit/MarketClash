// @vitest-environment node
import { Connection, SYSVAR_CLOCK_PUBKEY } from "@solana/web3.js";
import { describe, expect, it, vi } from "vitest";
import {
  BlockhashCache,
  chainTime,
  erConnection,
  nearestValidator,
} from "./connections";
import { ER_VALIDATORS } from "./validators";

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
});
