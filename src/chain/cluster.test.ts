import { describe, expect, it } from "vitest";
import { resolveClusterConfig } from "./cluster";

describe("resolveClusterConfig", () => {
  it("uses the public default endpoint for devnet and localnet", () => {
    expect(resolveClusterConfig({ cluster: "devnet" }).rpcUrl).toBe(
      "https://rpc.magicblock.app/devnet",
    );
    expect(resolveClusterConfig({ cluster: "localnet" }).rpcUrl).toBe(
      "http://127.0.0.1:8899",
    );
  });

  it("prefers an explicitly configured RPC URL", () => {
    expect(
      resolveClusterConfig({
        cluster: "devnet",
        rpcUrl: "https://rpc.example.test",
      }),
    ).toEqual({ cluster: "devnet", rpcUrl: "https://rpc.example.test" });
  });

  it("refuses to fall back to a public endpoint on mainnet-beta", () => {
    expect(() => resolveClusterConfig({ cluster: "mainnet-beta" })).toThrow(
      /explicit RPC URL is required/,
    );
  });
});
