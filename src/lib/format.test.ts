import { describe, expect, it } from "vitest";
import { formatSol } from "./format";

describe("formatSol", () => {
  it("formats stakes", () => {
    expect(formatSol(0n)).toBe("Free");
    expect(formatSol(10_000_000n)).toBe("0.01 SOL");
    expect(formatSol(1_000_000_000n)).toBe("1 SOL");
    expect(formatSol(1_234_567n)).toBe("0.001 SOL");
  });
});
