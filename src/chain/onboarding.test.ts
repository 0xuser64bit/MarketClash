// @vitest-environment node
import type { Transaction } from "@solana/web3.js";
import { Connection, Keypair } from "@solana/web3.js";
import { describe, expect, it, vi } from "vitest";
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

  it("refuses to send an empty transaction when every starter is claimed", async () => {
    const owner = Keypair.generate();
    const sign = vi.fn();
    const signer: TransactionSigner = {
      publicKey: owner.publicKey,
      signTransaction: (tx) => {
        sign();
        return Promise.resolve(tx);
      },
    };
    const connection = {
      getLatestBlockhash: vi.fn(),
      simulateTransaction: vi.fn(),
      sendRawTransaction: vi.fn(),
      confirmTransaction: vi.fn(),
    } as unknown as Connection;

    await expect(
      onboard(program, signer, connection, {
        starterClaimed: 0b111,
      } as ProfileView),
    ).rejects.toMatchObject({
      code: "TRANSACTION_FAILED",
      message: /already claimed/,
    });
    expect(sign).not.toHaveBeenCalled();
    expect(connection.getLatestBlockhash).not.toHaveBeenCalled();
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
