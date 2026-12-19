// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FileStore } from "./file-store";

const dir = () => mkdtempSync(join(tmpdir(), "mc-bot-"));

describe("FileStore", () => {
  it("persists across instances with owner-only permissions", () => {
    const path = join(dir(), "nested", "sessions.json");
    const store = new FileStore(path);
    store.setItem("a", "1");
    store.setItem("b", "2");
    store.removeItem("a");

    const again = new FileStore(path);
    expect(again.getItem("b")).toBe("2");
    expect(again.getItem("a")).toBeNull();
    expect(again.length).toBe(1);
    expect(again.key(0)).toBe("b");
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(existsSync(`${path}.tmp`)).toBe(false);
    expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({ b: "2" });
  });
});
