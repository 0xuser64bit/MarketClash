// @vitest-environment node
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { Logger } from "@/lib/logger";
import { loadBotKeypair, redactUrl } from "./house-bot";

const log = { info: vi.fn() } as unknown as Logger;

describe("redactUrl", () => {
  it("drops credentials and query strings, which often carry API keys", () => {
    expect(
      redactUrl("https://user:pw@rpc.example.com/devnet?api-key=s3cret"),
    ).toBe("https://rpc.example.com/devnet");
    expect(redactUrl("not a url")).toBe("(invalid URL)");
  });
});

describe("loadBotKeypair", () => {
  it("refuses to invent an identity unless asked to", () => {
    const path = join(mkdtempSync(join(tmpdir(), "mc-bot-")), "bot.json");
    expect(() => loadBotKeypair(path, false, log)).toThrow("HOUSE_BOT_CREATE");
  });

  it("creates an owner-only key file once, then reloads the same key", () => {
    const path = join(
      mkdtempSync(join(tmpdir(), "mc-bot-")),
      "keys",
      "bot.json",
    );
    const created = loadBotKeypair(path, true, log);
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(
      loadBotKeypair(path, false, log).publicKey.equals(created.publicKey),
    ).toBe(true);
  });
});
