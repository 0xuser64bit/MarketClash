// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  DEFAULT_VALIDATOR,
  ER_VALIDATORS,
  validatorByIdentity,
} from "./validators";

describe("ER validators", () => {
  it("are distinct MagicBlock devnet endpoints", () => {
    const identities = new Set(ER_VALIDATORS.map((v) => v.identity.toBase58()));
    expect(identities.size).toBe(ER_VALIDATORS.length);
    for (const v of ER_VALIDATORS) {
      expect(v.rpcUrl).toMatch(/^https:\/\/devnet-[a-z]+\.magicblock\.app$/);
      expect(v.wsUrl).toBe(v.rpcUrl.replace("https://", "wss://"));
    }
    expect(DEFAULT_VALIDATOR.id).toBe("us");
  });

  it("are found by identity in either form", () => {
    const eu = ER_VALIDATORS.find((v) => v.id === "eu");
    expect(eu && validatorByIdentity(eu.identity)?.id).toBe("eu");
    expect(eu && validatorByIdentity(eu.identity.toBase58())?.label).toBe(
      "Europe",
    );
    expect(
      validatorByIdentity("11111111111111111111111111111111"),
    ).toBeUndefined();
  });
});
