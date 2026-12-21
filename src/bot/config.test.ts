// @vitest-environment node
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseBotConfig } from "./config";

describe("parseBotConfig", () => {
  it("fills safe devnet defaults", () => {
    const config = parseBotConfig({});
    expect(config.keypairPath).toBe(
      join(homedir(), ".config/market-clash/house-bot.json"),
    );
    expect(config.createKeypair).toBe(false);
    expect(config.rpcUrl).toBe("https://rpc.magicblock.app/devnet");
    expect(config.openAfterSecs).toBe(10);
    expect(config.minBalanceSol).toBe(0.5);
  });

  it("reads and coerces overrides, ignoring empty values", () => {
    const config = parseBotConfig({
      HOUSE_BOT_CREATE: "1",
      HOUSE_BOT_OPEN_AFTER: "0",
      HOUSE_BOT_MIN_BALANCE: "",
      HOUSE_BOT_DATA: "/var/lib/bot",
    });
    expect(config.createKeypair).toBe(true);
    expect(config.openAfterSecs).toBe(0);
    expect(config.minBalanceSol).toBe(0.5);
    expect(config.dataDir).toBe("/var/lib/bot");
  });

  it("rejects malformed numbers and URLs instead of running with NaN", () => {
    expect(() => parseBotConfig({ HOUSE_BOT_OPEN_AFTER: "soon" })).toThrow(
      /HOUSE_BOT_OPEN_AFTER/,
    );
    expect(() => parseBotConfig({ HOUSE_BOT_RPC_URL: "devnet" })).toThrow(
      /HOUSE_BOT_RPC_URL/,
    );
  });

  it("uses one keypair and data dir by default", () => {
    const config = parseBotConfig({});
    expect(config.workers).toHaveLength(1);
    expect(config.workers[0]?.keypairPath).toBe(config.keypairPath);
    expect(config.workers[0]?.dataDir).toBe(config.dataDir);
  });

  it("runs a comma-separated pool with one data dir per worker", () => {
    const config = parseBotConfig({
      HOUSE_BOT_KEYPAIRS: " ~/keys/bot-a.json , /state/keys/bot-b.json ",
      HOUSE_BOT_DATA: "/state/data",
    });
    expect(config.workers).toHaveLength(2);
    expect(config.workers[0]?.keypairPath).toBe(
      join(homedir(), "keys/bot-a.json"),
    );
    expect(config.workers[0]?.dataDir).toBe("/state/data/bot-1");
    expect(config.workers[1]?.keypairPath).toBe("/state/keys/bot-b.json");
    expect(config.workers[1]?.dataDir).toBe("/state/data/bot-2");
    expect(config.keypairPath).toBe(config.workers[0]?.keypairPath);
  });

  it("refuses an empty keypair list", () => {
    expect(() => parseBotConfig({ HOUSE_BOT_KEYPAIRS: " , , " })).toThrow(
      /HOUSE_BOT_KEYPAIRS/,
    );
  });
});
