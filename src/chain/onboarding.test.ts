// @vitest-environment node
import type { Transaction } from "@solana/web3.js";
import { Connection, Keypair } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import type { ProfileView } from "./client";
import { missingStarters, onboard } from "./onboarding";
import { profilePda, programFor } from "./program";
import type { TransactionSigner } from "./tx";

const program = programFor(new Connection("http://127.0.0.1:1"));

describe("onboarding", () => {
  it("lists unclaimed starter slots from the profile bitmask", () => {
    expect(missingStarters(null)).toEqual([0, 1, 2]);
    expect(missingStarters({ starterClaimed: 0b101 } as ProfileView)).toEqual([
      1,
    ]);
    expect(missingStarters({ starterClaimed: 0b111 } as ProfileView)).toEqual(
      [],
    );
  });

  it("creates the profile and claims all three cards in one transaction", async () => {
    const owner = Keypair.generate();
    let sent: Transaction | undefined;
    const signer: TransactionSigner = {
      publicKey: owner.publicKey,
      signTransaction: (tx) => {
        tx.partialSign(owner);
        sent = tx;
        return Promise.resolve(tx);
      },
    };
    const connection = {
      getLatestBlockhash: () =>
        Promise.resolve({
          blockhash: "11111111111111111111111111111111",
          lastValidBlockHeight: 1,
        }),
      simulateTransaction: () => Promise.resolve({ value: { err: null } }),
      sendRawTransaction: () => Promise.resolve("sig"),
      confirmTransaction: () => Promise.resolve({ value: { err: null } }),
    } as unknown as Connection;

    await expect(onboard(program, signer, connection, null)).resolves.toBe(
      "sig",
    );
    expect(sent?.instructions).toHaveLength(4);
    expect(
      sent?.instructions[0]?.keys.some((k) =>
        k.pubkey.equals(profilePda(owner.publicKey)),
      ),
    ).toBe(true);
    expect(sent?.verifySignatures()).toBe(true);
    expect(sent?.serialize().length).toBeLessThanOrEqual(1232);
  });
});
