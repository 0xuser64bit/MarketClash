// @vitest-environment node
import { PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { addressUrl, txUrl } from "./explorer";
import { DEFAULT_VALIDATOR } from "./validators";

describe("explorer links", () => {
  it("points base-layer links at devnet", () => {
    expect(txUrl("sig")).toBe(
      "https://explorer.solana.com/tx/sig?cluster=devnet",
    );
    expect(addressUrl(PublicKey.default)).toBe(
      "https://explorer.solana.com/address/11111111111111111111111111111111?cluster=devnet",
    );
  });

  it("opens ER links through the validator's RPC", () => {
    expect(txUrl("sig", DEFAULT_VALIDATOR)).toBe(
      "https://explorer.solana.com/tx/sig?cluster=custom&customUrl=https%3A%2F%2Fdevnet-us.magicblock.app",
    );
  });
});
