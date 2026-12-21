import { describe, expect, it, vi } from "vitest";
import { createAppEnv } from "./env";

const unset = {
  NEXT_PUBLIC_SOLANA_CLUSTER: undefined,
  NEXT_PUBLIC_SOLANA_RPC_URL: undefined,
  NEXT_PUBLIC_LOG_LEVEL: undefined,
  NEXT_PUBLIC_HOUSE_BOT: undefined,
  NEXT_PUBLIC_HOUSE_BOTS: undefined,
  NODE_ENV: undefined,
};

describe("createAppEnv", () => {
  it("defaults to devnet when nothing is configured", () => {
    expect(createAppEnv(unset).NEXT_PUBLIC_SOLANA_CLUSTER).toBe("devnet");
  });

  it("treats empty strings as unset", () => {
    const env = createAppEnv({
      ...unset,
      NEXT_PUBLIC_SOLANA_CLUSTER: "",
      NEXT_PUBLIC_SOLANA_RPC_URL: "",
    });
    expect(env.NEXT_PUBLIC_SOLANA_CLUSTER).toBe("devnet");
    expect(env.NEXT_PUBLIC_SOLANA_RPC_URL).toBeUndefined();
  });

  it.each([
    ["an unknown cluster", { NEXT_PUBLIC_SOLANA_CLUSTER: "testnet-x" }],
    ["a non-http RPC URL", { NEXT_PUBLIC_SOLANA_RPC_URL: "ftp://rpc.test" }],
    ["a malformed house bot key", { NEXT_PUBLIC_HOUSE_BOT: "not-a-key!" }],
    [
      "a malformed house bot list",
      { NEXT_PUBLIC_HOUSE_BOTS: "not-a-key!,also-bad" },
    ],
    [
      "mainnet without an RPC URL",
      { NEXT_PUBLIC_SOLANA_CLUSTER: "mainnet-beta" },
    ],
  ])("rejects %s", (_, overrides) => {
    // The library logs the issues before throwing; keep test output clean.
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => createAppEnv({ ...unset, ...overrides })).toThrow(
      /Invalid environment variables/,
    );
  });

  it("accepts mainnet with an explicit RPC URL", () => {
    const env = createAppEnv({
      ...unset,
      NEXT_PUBLIC_SOLANA_CLUSTER: "mainnet-beta",
      NEXT_PUBLIC_SOLANA_RPC_URL: "https://rpc.example.test",
    });
    expect(env.NEXT_PUBLIC_SOLANA_CLUSTER).toBe("mainnet-beta");
  });

  it("accepts a comma-separated list of house bot keys", () => {
    const env = createAppEnv({
      ...unset,
      NEXT_PUBLIC_HOUSE_BOT: "CYvKy977Fqw2rwNAGYUJkiNeJ3RyAxvTom3xaiNqxr54",
      NEXT_PUBLIC_HOUSE_BOTS:
        "9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4, CYvKy977Fqw2rwNAGYUJkiNeJ3RyAxvTom3xaiNqxr54",
    });
    expect(env.NEXT_PUBLIC_HOUSE_BOTS).toContain("9XvWmQJ3LhWn9N2");
  });
});
