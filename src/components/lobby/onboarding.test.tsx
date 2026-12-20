import { Keypair, LAMPORTS_PER_SOL, type PublicKey } from "@solana/web3.js";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileView } from "@/chain/client";
import { requestDevnetSol } from "@/chain/faucet";
import { onboard } from "@/chain/onboarding";
import { Onboarding } from "./onboarding";

const hooks = vi.hoisted(() => ({
  signer: null as {
    publicKey: PublicKey;
    signTransaction: () => Promise<never>;
  } | null,
}));

vi.mock("@/components/hooks/use-chain", () => ({
  useProgram: () => ({}),
  useSigner: () => hooks.signer,
  useProfile: () => ({ data: undefined, loading: true }),
  requireSigner: (signer: unknown) => {
    if (!signer) throw new Error("Connect a wallet first.");
    return signer;
  },
}));
vi.mock("@/chain/connections", () => ({ baseConnection: () => ({}) }));
vi.mock("@/chain/faucet", () => ({ requestDevnetSol: vi.fn() }));
vi.mock("@/chain/onboarding", () => ({ onboard: vi.fn() }));
vi.mock("@/components/wallet/wallet-button", () => ({
  shortKey: (key: string) => key,
}));

const profile = (starterClaimed: number): ProfileView => ({
  address: Keypair.generate().publicKey,
  authority: Keypair.generate().publicKey,
  rating: 1000,
  wins: 0,
  losses: 0,
  draws: 0,
  matchesPlayed: 0,
  cardsMinted: 1,
  starterClaimed,
  totalPnlCents: 0,
  createdAt: 0,
});

beforeEach(() => {
  hooks.signer = {
    publicKey: Keypair.generate().publicKey,
    signTransaction: () => Promise.reject(new Error("unused")),
  };
  vi.mocked(requestDevnetSol).mockReset().mockResolvedValue("airdrop-sig");
  vi.mocked(onboard).mockReset().mockResolvedValue("onboard-sig");
});

describe("Onboarding", () => {
  it("uses the profile the lobby already read instead of creating it again", async () => {
    const existing = profile(0b011);
    render(
      <Onboarding
        profile={existing}
        balance={LAMPORTS_PER_SOL}
        onFunded={() => Promise.resolve()}
        onDone={() => Promise.resolve()}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Claim starter cards" }),
    );
    await waitFor(() => expect(onboard).toHaveBeenCalledOnce());
    expect(vi.mocked(onboard).mock.calls[0]?.[3]).toBe(existing);
  });

  it("waits for the balance before trying to onboard an empty wallet", () => {
    render(
      <Onboarding
        profile={null}
        balance={undefined}
        onFunded={() => Promise.resolve()}
        onDone={() => Promise.resolve()}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Checking balance…" }),
    ).toBeDisabled();
  });

  it("offers a retry when the balance read failed", () => {
    const refresh = vi.fn(() => Promise.resolve());
    render(
      <Onboarding
        profile={null}
        balance={undefined}
        balanceError={new Error("RPC down")}
        onRefreshBalance={refresh}
        onFunded={() => Promise.resolve()}
        onDone={() => Promise.resolve()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Could not read your balance/,
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("asks the faucet first when the wallet is below the minimum", async () => {
    const onFunded = vi.fn(() => Promise.resolve());
    const onDone = vi.fn(() => Promise.resolve());
    render(
      <Onboarding
        profile={null}
        balance={0.01 * LAMPORTS_PER_SOL}
        onFunded={onFunded}
        onDone={onDone}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Create profile & claim cards" }),
    );
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(requestDevnetSol).toHaveBeenCalledOnce();
    expect(onFunded).toHaveBeenCalledOnce();
    expect(onboard).toHaveBeenCalledOnce();
    expect(vi.mocked(onboard).mock.calls[0]?.[3]).toBeNull();
  });
});
