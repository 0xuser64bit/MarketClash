import { Keypair, type PublicKey } from "@solana/web3.js";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MatchView } from "@/chain/client";
import { MatchProof } from "./match-proof";

const mocks = vi.hoisted(() => ({
  live: null as unknown as {
    match: MatchView | null;
    location: "loading" | "base" | "delegated" | "missing";
    validator: null;
    live: boolean;
    version: number;
  },
  panel: null as {
    match: MatchView;
    onEr: boolean;
    entries: readonly { label: string }[];
  } | null,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/chain/validators", () => ({
  DEFAULT_VALIDATOR: { label: "Test validator" },
  validatorByIdentity: () => ({ label: "Test validator" }),
}));
vi.mock("@/components/hooks/use-activity", () => ({
  useActivity: (match: string) => ({
    entries: [{ label: `sent for ${match}` }],
    track: vi.fn(),
  }),
}));
vi.mock("@/components/hooks/use-match", () => ({
  useMatch: () => mocks.live,
}));
vi.mock("@/components/match/proof-panel", () => ({
  ProofPanel: (props: NonNullable<typeof mocks.panel>) => {
    mocks.panel = props;
    return <div data-testid="proof" />;
  },
}));

beforeEach(() => {
  mocks.panel = null;
  mocks.live = {
    match: null,
    location: "loading",
    validator: null,
    live: true,
    version: 1,
  };
});

describe("MatchProof", () => {
  it("waits on the match read with a page gate", () => {
    const address = Keypair.generate().publicKey.toBase58();
    render(<MatchProof address={address} />);
    expect(
      screen.getByText("Finding the match on Solana…"),
    ).toBeInTheDocument();
  });

  it("says when there is no match at the address", () => {
    const address = Keypair.generate().publicKey.toBase58();
    mocks.live = { ...mocks.live, location: "base" };
    render(<MatchProof address={address} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/No such match/);
  });

  it("shows the proof and a way back to the match", () => {
    const key: PublicKey = Keypair.generate().publicKey;
    const address = key.toBase58();
    mocks.live = {
      ...mocks.live,
      match: { address: key } as MatchView,
      location: "delegated",
    };
    render(<MatchProof address={address} />);
    expect(screen.getByTestId("proof")).toBeInTheDocument();
    expect(mocks.panel?.onEr).toBe(true);
    expect(mocks.panel?.entries).toEqual([{ label: `sent for ${address}` }]);
    expect(
      screen.getByRole("link", { name: "← Back to the match" }),
    ).toHaveAttribute("href", `/match/${address}`);
  });
});
