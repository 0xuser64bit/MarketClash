import { Keypair } from "@solana/web3.js";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { MatchView } from "@/chain/client";
import type { ActivityEntry } from "@/components/hooks/use-activity";
import { ProofPanel, medianRollupMs } from "./proof-panel";

// The explorer and program modules derive addresses from env at import.
vi.mock("@/chain/explorer", () => ({
  addressUrl: (a: { toString(): string }) => `https://explorer.test/${a}`,
  txUrl: (s: string) => `https://explorer.test/tx/${s}`,
}));
vi.mock("@/chain/program", () => ({
  PROGRAM_ID: Keypair.generate().publicKey,
}));

type Rollup = NonNullable<ActivityEntry["validator"]>;
const rollup = {} as Rollup;
const entry = (
  id: number,
  ms: number,
  over: Partial<ActivityEntry> = {},
): ActivityEntry => ({
  id,
  label: `Commit round ${id}`,
  validator: rollup,
  signature: `sig${id}`,
  ms,
  ok: true,
  ...over,
});

const match = {
  address: Keypair.generate().publicKey,
  status: "active",
  stakeLamports: 10_000_000n,
  windowSecs: 20,
  matchId: 7n,
  delegatedAt: 1,
} as MatchView;

describe("medianRollupMs", () => {
  it("takes the median of successful rollup transactions only", () => {
    expect(medianRollupMs([])).toBeNull();
    expect(
      medianRollupMs([
        entry(1, 40),
        entry(2, 90),
        entry(3, 60),
        entry(4, 5, { ok: false }),
        entry(5, 900, { validator: null }),
      ]),
    ).toBe(60);
  });
});

describe("ProofPanel", () => {
  it("lists each transaction with its place, time and explorer link", () => {
    render(
      <ProofPanel
        match={match}
        onEr
        validatorLabel="Asia"
        validatorRpc={rollup}
        entries={[entry(1, 42), entry(2, 380, { ok: false, signature: null })]}
      />,
    );
    expect(
      screen.getByText("Live on the MagicBlock Ephemeral Rollup (Asia)."),
    ).toBeInTheDocument();
    expect(screen.getByText("No. 7")).toBeInTheDocument();
    expect(screen.getByText("42 ms")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Commit round 1 on the explorer" }),
    ).toHaveAttribute("href", "https://explorer.test/tx/sig1");
    expect(screen.getByText(/Commit round 2/)).toHaveClass("text-loss");
    expect(
      screen.getByRole("link", { name: /Live state on the rollup/ }),
    ).toBeInTheDocument();
  });
});
