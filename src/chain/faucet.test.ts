// @vitest-environment node
import { type Connection, PublicKey } from "@solana/web3.js";
import { describe, expect, it, vi } from "vitest";
import { isRateLimited, requestDevnetSol } from "./faucet";

const latest = { blockhash: "1111", lastValidBlockHeight: 9 };

describe("requestDevnetSol", () => {
  it("requests an airdrop and waits for confirmation", async () => {
    const connection = {
      requestAirdrop: vi.fn(() => Promise.resolve("sig")),
      getLatestBlockhash: vi.fn(() => Promise.resolve(latest)),
      confirmTransaction: vi.fn(() =>
        Promise.resolve({ value: { err: null } }),
      ),
    };
    await expect(
      requestDevnetSol(
        connection as unknown as Connection,
        PublicKey.default,
        5,
      ),
    ).resolves.toBe("sig");
    expect(connection.requestAirdrop).toHaveBeenCalledWith(
      PublicKey.default,
      5,
    );
    expect(connection.confirmTransaction).toHaveBeenCalledWith(
      { signature: "sig", ...latest },
      "confirmed",
    );
  });

  it("reports a rate-limited faucet as a user-facing AppError", async () => {
    const connection = {
      requestAirdrop: () => Promise.reject(new Error("429 Too Many Requests")),
    };
    await expect(
      requestDevnetSol(connection as unknown as Connection, PublicKey.default),
    ).rejects.toMatchObject({
      code: "TRANSACTION_FAILED",
      message: /rate-limiting/,
    });
  });

  it("words other failures neutrally", async () => {
    const connection = {
      requestAirdrop: () => Promise.reject(new Error("fetch failed")),
    };
    await expect(
      requestDevnetSol(connection as unknown as Connection, PublicKey.default),
    ).rejects.toMatchObject({ message: /did not respond/ });
  });

  it("refuses to run on mainnet", async () => {
    const connection = { requestAirdrop: vi.fn() };
    await expect(
      requestDevnetSol(
        connection as unknown as Connection,
        PublicKey.default,
        1,
        "mainnet-beta",
      ),
    ).rejects.toMatchObject({ code: "INVALID_CONFIGURATION" });
    expect(connection.requestAirdrop).not.toHaveBeenCalled();
  });
});

describe("isRateLimited", () => {
  it("matches the faucet's limits, not any number containing 429", () => {
    expect(isRateLimited(new Error("429 Too Many Requests"))).toBe(true);
    expect(isRateLimited("airdrop limit reached for today")).toBe(true);
    expect(isRateLimited(new Error("blockhash expired at slot 14291"))).toBe(
      false,
    );
  });
});
