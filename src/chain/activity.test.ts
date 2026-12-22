// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  type ActivityEntry,
  MAX_ACTIVITY,
  activityRecord,
  matchActivity,
  saveActivity,
} from "./activity";
import { sessionMatches } from "./session";
import { ER_VALIDATORS } from "./validators";

class MemoryStore {
  private readonly map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

const SIGNATURE = "5".repeat(88);
const validator = ER_VALIDATORS[2] ?? null;
const entry = (
  label: string,
  over: Partial<ActivityEntry> = {},
): Omit<ActivityEntry, "id"> => ({
  label,
  validator,
  signature: SIGNATURE,
  ms: 250,
  ok: true,
  ...over,
});
const labels = (store: MemoryStore, match: string) =>
  matchActivity(activityRecord(store), match).map((e) => e.label);

describe("activity", () => {
  it("returns a match's transactions newest first, with where they ran", () => {
    const store = new MemoryStore();
    saveActivity(store, "a", entry("Commit round 1"));
    saveActivity(store, "b", entry("Other match"));
    saveActivity(
      store,
      "a",
      entry("Settle on Solana", {
        validator: null,
        signature: null,
        ok: false,
      }),
    );
    expect(matchActivity(activityRecord(store), "a")).toEqual([
      {
        id: 3,
        label: "Settle on Solana",
        validator: null,
        signature: null,
        ms: 250,
        ok: false,
      },
      { id: 1, ...entry("Commit round 1") },
    ]);
  });

  it("keeps a bounded list, dropping the oldest", () => {
    const store = new MemoryStore();
    for (let i = 0; i <= MAX_ACTIVITY; i += 1)
      saveActivity(store, "a", entry(`tx ${i}`));
    const kept = labels(store, "a");
    expect(kept).toHaveLength(MAX_ACTIVITY);
    expect(kept[0]).toBe(`tx ${MAX_ACTIVITY}`);
    expect(kept.at(-1)).toBe("tx 1");
  });

  it("is not mistaken for a match session", () => {
    const store = new MemoryStore();
    saveActivity(store, "a", entry("Commit round 1"));
    expect(sessionMatches(store)).toEqual([]);
  });

  it("skips corrupt entries and recovers from a corrupt list", () => {
    const store = new MemoryStore();
    saveActivity(store, "a", entry("Commit round 1"));
    const key = store.key(0) as string;
    const [good] = JSON.parse(store.getItem(key) as string) as object[];
    store.setItem(
      key,
      JSON.stringify([
        good,
        null,
        { ...good, validator: "mars" },
        { ...good, signature: "../../evil" },
        { ...good, ms: "fast" },
      ]),
    );
    expect(labels(store, "a")).toEqual(["Commit round 1"]);

    store.setItem(key, "{not json");
    expect(labels(store, "a")).toEqual([]);
    saveActivity(store, "a", entry("Commit round 2"));
    expect(labels(store, "a")).toEqual(["Commit round 2"]);
  });
});
