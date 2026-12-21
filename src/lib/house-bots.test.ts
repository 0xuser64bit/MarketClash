import { describe, expect, it } from "vitest";
import { parseHouseBotKeys, pickHouseBotKey } from "./house-bots";

const A = "CYvKy977Fqw2rwNAGYUJkiNeJ3RyAxvTom3xaiNqxr54";
const B = "9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4";

describe("parseHouseBotKeys", () => {
  it("merges the single key and the list, trimming and dropping blanks", () => {
    expect(parseHouseBotKeys(undefined, undefined)).toEqual([]);
    expect(parseHouseBotKeys(A, undefined)).toEqual([A]);
    expect(parseHouseBotKeys(undefined, ` ${B} , ${A} `)).toEqual([B, A]);
    expect(parseHouseBotKeys(A, `${A}, ${B},`)).toEqual([A, B]);
  });
});

describe("pickHouseBotKey", () => {
  it("returns null when no bot is configured", () => {
    expect(pickHouseBotKey([])).toBeNull();
  });

  it("spreads choices across the pool and clamps a random of 1", () => {
    expect(pickHouseBotKey([A, B], () => 0)).toBe(A);
    expect(pickHouseBotKey([A, B], () => 0.5)).toBe(B);
    expect(pickHouseBotKey([A, B], () => 0.999)).toBe(B);
    expect(pickHouseBotKey([A, B], () => 1)).toBe(B);
    expect(pickHouseBotKey([A], () => 0.9)).toBe(A);
  });
});
