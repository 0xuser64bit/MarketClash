import { describe, expect, it } from "vitest";
import { AppError } from "./errors";
import { createLogger, stringifyRecord, type LogRecord } from "./logger";

function capture(level: "debug" | "info" | "warn" | "error" = "debug") {
  const records: LogRecord[] = [];
  const logger = createLogger({
    level,
    sink: (record) => records.push(record),
    now: () => new Date("2026-01-01T00:00:00.000Z"),
  });
  return { logger, records };
}

describe("createLogger", () => {
  it("emits structured records with level, time and message", () => {
    const { logger, records } = capture();
    logger.info("match created", { matchId: "m1" });

    expect(records).toEqual([
      {
        level: "info",
        time: "2026-01-01T00:00:00.000Z",
        msg: "match created",
        matchId: "m1",
      },
    ]);
  });

  it("drops records below the configured level", () => {
    const { logger, records } = capture("warn");
    logger.debug("d");
    logger.info("i");
    logger.warn("w");
    logger.error("e");

    expect(records.map((r) => r.level)).toEqual(["warn", "error"]);
  });

  it("adds child bindings without letting context overwrite core fields", () => {
    const { logger, records } = capture();
    logger
      .child({ scope: "game" })
      .info("ready", { level: "spoofed", msg: "spoofed" });

    expect(records[0]).toMatchObject({
      scope: "game",
      level: "info",
      msg: "ready",
    });
  });

  it("serializes errors found in the context", () => {
    const { logger, records } = capture();
    logger.error("boot failed", {
      err: new AppError("GAME_RUNTIME", "no canvas"),
    });

    expect(records[0]?.err).toMatchObject({
      name: "AppError",
      code: "GAME_RUNTIME",
      message: "no canvas",
    });
  });
});

describe("stringifyRecord", () => {
  it("stringifies bigint values and circular references", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;

    const line = stringifyRecord({
      level: "info",
      time: "t",
      msg: "m",
      lamports: 5_000_000_000n,
      circular,
    });

    expect(JSON.parse(line)).toMatchObject({
      lamports: "5000000000",
      circular: { self: "[Circular]" },
    });
  });
});
