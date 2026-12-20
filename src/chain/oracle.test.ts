// @vitest-environment node
import { Connection, Keypair } from "@solana/web3.js";
import { describe, expect, it, vi } from "vitest";
import { ASSETS } from "@/lib/rules";
import { FEED_KEYS, decodeFeed, fetchPrices } from "./oracle";
import { ORACLE_PROGRAM_ID } from "./program";

/** A PriceUpdateV3 account as the MagicBlock oracle writes it (144 bytes). */
function feedAccount(
  price: bigint,
  publishTime: bigint,
  level: 0 | 1 = 1,
): Uint8Array {
  const data = new Uint8Array(144);
  data.set([234, 161, 14, 36, 172, 239, 15, 232], 0);
  const view = new DataView(data.buffer);
  let offset = 8 + 32;
  data[offset] = level;
  offset += level === 0 ? 2 : 1;
  offset += 32;
  view.setBigInt64(offset, price, true);
  offset += 8 + 8;
  view.setInt32(offset, -8, true);
  offset += 4;
  view.setBigInt64(offset, publishTime, true);
  return data;
}

describe("decodeFeed", () => {
  it("reads price and publish time for both verification levels", () => {
    expect(decodeFeed(feedAccount(5_794_630_123n, 1_766_000_000n))).toEqual({
      price: 5_794_630_123n,
      publishTime: 1_766_000_000,
    });
    expect(decodeFeed(feedAccount(42n, 7n, 0))).toEqual({
      price: 42n,
      publishTime: 7,
    });
  });

  it("rejects other accounts and non-positive prices", () => {
    const wrong = feedAccount(1n, 1n);
    wrong[0] = 0;
    expect(decodeFeed(wrong)).toBeNull();
    expect(decodeFeed(feedAccount(0n, 1n))).toBeNull();
    expect(decodeFeed(new Uint8Array(20))).toBeNull();
  });

  it("returns null for a truncated Partial update or an unknown verification level", () => {
    // A Partial level carries one extra byte, so 101 bytes is one short of publish_time.
    const truncated = feedAccount(42n, 7n, 0).slice(0, 101);
    expect(() => decodeFeed(truncated)).not.toThrow();
    expect(decodeFeed(truncated)).toBeNull();
    const unknown = feedAccount(42n, 7n, 1);
    unknown[40] = 2;
    expect(decodeFeed(unknown)).toBeNull();
  });
});

describe("fetchPrices", () => {
  it("returns prices in asset order and ignores accounts the oracle does not own", async () => {
    expect(FEED_KEYS.map((k) => k.toBase58())).toEqual(
      ASSETS.map((a) => a.feed),
    );
    const connection = new Connection("http://127.0.0.1:1");
    const other = Keypair.generate().publicKey;
    vi.spyOn(connection, "getMultipleAccountsInfo").mockResolvedValue(
      ASSETS.map((_, i) => ({
        data: Buffer.from(feedAccount(BigInt(100 + i), 1n)),
        owner: i === 1 ? other : ORACLE_PROGRAM_ID,
        executable: false,
        lamports: 1,
      })),
    );
    const prices = await fetchPrices(connection);
    expect(prices[0]?.price).toBe(100n);
    expect(prices[1]).toBeNull();
    expect(prices[5]?.price).toBe(105n);
  });
});
