import { describe, expect, it } from "vitest";
import { formatSol, seriesChangeBp, shortKey } from "./format";

describe("shortKey", () => {
  it("keeps the first and last four characters", () => {
    expect(shortKey("F5v1ScyKCULEznDB4rKyDpWpfgcRr2wfpHvHCBCx7fNU")).toBe(
      "F5v1…7fNU",
    );
  });
});

describe("formatSol", () => {
  it("formats stakes", () => {
    expect(formatSol(0n)).toBe("Free");
    expect(formatSol(10_000_000n)).toBe("0.01 SOL");
    expect(formatSol(1_000_000_000n)).toBe("1 SOL");
    expect(formatSol(1_234_567n)).toBe("0.001 SOL");
  });
});

describe("seriesChangeBp", () => {
  it("measures the series end against its start in basis points", () => {
    expect(seriesChangeBp([100_000n, 100_050n])).toBe(5);
    expect(seriesChangeBp([100_000n, 99_000n, 99_900n])).toBe(-10);
  });

  it("waits for two usable points", () => {
    expect(seriesChangeBp([])).toBeNull();
    expect(seriesChangeBp([100n])).toBeNull();
    expect(seriesChangeBp([0n, 100n])).toBeNull();
  });
});
