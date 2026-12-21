import { Keypair, PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import type { MatchView } from "@/chain/client";
import { matchSummary } from "./match-summary";

const me = Keypair.generate().publicKey;
const them = Keypair.generate().publicKey;

function match(overrides: Partial<MatchView>): MatchView {
  return {
    players: [me, them],
    status: "finished",
    settled: true,
    winner: 0,
    totals: [36_560, -36_360],
    ...overrides,
  } as MatchView;
}

describe("matchSummary", () => {
  it("reads a delegated match as live, whatever its status", () => {
    expect(matchSummary(match({ status: "active" }), me, true)).toMatchObject({
      status: "Live",
      tone: "live",
      totalCents: null,
    });
  });

  it.each([
    ["open", "Waiting"],
    ["ready", "Starting"],
    ["awaitingSeed", "Starting"],
    ["active", "In play"],
  ] as const)("names a %s match %s", (status, label) => {
    expect(matchSummary(match({ status }), me, false).status).toBe(label);
  });

  it("gives the result from the player's seat, with their total", () => {
    expect(matchSummary(match({ winner: 0 }), me, false)).toMatchObject({
      status: "Won",
      tone: "gain",
      totalCents: 36_560,
    });
    expect(
      matchSummary(match({ winner: 0, players: [them, me] }), me, false),
    ).toMatchObject({ status: "Lost", tone: "loss", totalCents: -36_360 });
    expect(matchSummary(match({ winner: 2 }), me, false).status).toBe("Draw");
  });

  it("flags finished and voided matches that still need settling", () => {
    for (const status of ["finished", "voided"] as const) {
      expect(
        matchSummary(match({ status, settled: false }), me, false),
      ).toMatchObject({ status: "To settle", tone: "attention" });
    }
    expect(matchSummary(match({ status: "voided" }), me, false).status).toBe(
      "Voided",
    );
  });

  it("names the opponent: an open seat, the house bot, or a short key", () => {
    const open = match({ status: "open", players: [me, PublicKey.default] });
    expect(matchSummary(open, me, false).opponent).toBe("Open seat");
    expect(matchSummary(match({}), me, false, [them.toBase58()]).opponent).toBe(
      "House bot",
    );
    const key = them.toBase58();
    expect(matchSummary(match({}), me, false).opponent).toBe(
      `${key.slice(0, 4)}…${key.slice(-4)}`,
    );
  });
});
