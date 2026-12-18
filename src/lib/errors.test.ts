import { describe, expect, it } from "vitest";
import { AppError, getErrorDigest, isAppError, serializeError } from "./errors";

describe("AppError", () => {
  it("carries a code and an optional cause", () => {
    const cause = new Error("socket closed");
    const error = new AppError("GAME_RUNTIME", "boot failed", { cause });

    expect(isAppError(error)).toBe(true);
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("GAME_RUNTIME");
    expect(error.cause).toBe(cause);
  });

  it("is distinguishable from plain errors", () => {
    expect(isAppError(new Error("x"))).toBe(false);
    expect(isAppError("x")).toBe(false);
  });
});

describe("serializeError", () => {
  it("serializes AppError with its code and cause chain", () => {
    const serialized = serializeError(
      new AppError("INVALID_CONFIGURATION", "bad config", {
        cause: new TypeError("not a url"),
      }),
    );

    expect(serialized).toMatchObject({
      name: "AppError",
      code: "INVALID_CONFIGURATION",
      message: "bad config",
      cause: { name: "TypeError", message: "not a url" },
    });
  });

  it("bounds the cause chain", () => {
    let error = new Error("root");
    for (let i = 0; i < 10; i += 1)
      error = new Error(`level ${i}`, { cause: error });

    let depth = 0;
    for (let node = serializeError(error); node.cause; node = node.cause)
      depth += 1;
    expect(depth).toBe(3);
  });

  it("handles thrown non-Error values", () => {
    expect(serializeError("boom")).toEqual({
      name: "NonError",
      message: "boom",
    });
    expect(serializeError({ reason: 42 })).toEqual({
      name: "NonError",
      message: '{"reason":42}',
    });
  });
});

describe("getErrorDigest", () => {
  it("reads the Next.js digest when present", () => {
    expect(
      getErrorDigest(Object.assign(new Error("x"), { digest: "abc" })),
    ).toBe("abc");
    expect(getErrorDigest(new Error("x"))).toBeUndefined();
    expect(getErrorDigest(null)).toBeUndefined();
  });
});
