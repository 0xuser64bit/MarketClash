// @vitest-environment node
import { Connection, Keypair, SystemProgram } from "@solana/web3.js";
import { describe, expect, it, vi } from "vitest";
import { isAppError } from "@/lib/errors";
import { describeFailure, keypairSigner, sendInstructions } from "./tx";

describe("describeFailure", () => {
  it("names program errors from the IDL", () => {
    expect(describeFailure({ InstructionError: [0, { Custom: 6000 }] })).toBe(
      "Only the configured admin may do this (NotAdmin)",
    );
    expect(
      describeFailure(null, ["Program log: custom program error: 0x1770"]),
    ).toContain("NotAdmin");
  });

  it("falls back to Anchor's message or a generic reason", () => {
    expect(
      describeFailure(null, [
        "Program log: AnchorError ... Error Message: Constraint seeds.",
      ]),
    ).toBe("Constraint seeds.");
    expect(describeFailure({ InstructionError: [0, { Custom: 1 }] })).toBe(
      "Program error 1.",
    );
    expect(describeFailure("BlockhashNotFound")).toBe(
      "The transaction failed.",
    );
  });
});

describe("sendInstructions", () => {
  const payer = Keypair.generate();
  const ix = SystemProgram.transfer({
    fromPubkey: payer.publicKey,
    toPubkey: Keypair.generate().publicKey,
    lamports: 1,
  });

  function fakeConnection() {
    const connection = new Connection("http://127.0.0.1:1");
    vi.spyOn(connection, "getLatestBlockhash").mockResolvedValue({
      blockhash: "11111111111111111111111111111111",
      lastValidBlockHeight: 10,
    });
    vi.spyOn(connection, "simulateTransaction").mockResolvedValue({
      context: { slot: 1 },
      value: { err: null, logs: [], accounts: null, unitsConsumed: 1 },
    });
    return connection;
  }

  it("signs, sends and confirms", async () => {
    const connection = fakeConnection();
    const send = vi
      .spyOn(connection, "sendRawTransaction")
      .mockResolvedValue("sig");
    vi.spyOn(connection, "confirmTransaction").mockResolvedValue({
      context: { slot: 1 },
      value: { err: null },
    });
    await expect(
      sendInstructions(connection, keypairSigner(payer), [ix]),
    ).resolves.toBe("sig");
    expect(send).toHaveBeenCalledOnce();
  });

  it("skips the confirmation round-trip on an Ephemeral Rollup", async () => {
    const connection = fakeConnection();
    vi.spyOn(connection, "sendRawTransaction").mockResolvedValue("er-sig");
    const confirm = vi.spyOn(connection, "confirmTransaction");
    await expect(
      sendInstructions(connection, keypairSigner(payer), [ix], {
        executedOnSend: true,
      }),
    ).resolves.toBe("er-sig");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("reports onchain failures with the program reason", async () => {
    const connection = fakeConnection();
    vi.spyOn(connection, "sendRawTransaction").mockResolvedValue("sig");
    vi.spyOn(connection, "confirmTransaction").mockResolvedValue({
      context: { slot: 1 },
      value: { err: { InstructionError: [0, { Custom: 6000 }] } },
    });
    vi.spyOn(connection, "getTransaction").mockResolvedValue(null);
    const error: unknown = await sendInstructions(
      connection,
      keypairSigner(payer),
      [ix],
    ).catch((e: unknown) => e);
    expect(isAppError(error) && error.code).toBe("TRANSACTION_FAILED");
    expect((error as Error).message).toContain("NotAdmin");
  });

  it("simulates first and never asks the wallet to sign a failing transaction", async () => {
    const connection = fakeConnection();
    vi.spyOn(connection, "simulateTransaction").mockResolvedValue({
      context: { slot: 1 },
      value: {
        err: { InstructionError: [0, { Custom: 6000 }] },
        logs: [],
        accounts: null,
        unitsConsumed: 1,
      },
    });
    const sign = vi.fn();
    const error: unknown = await sendInstructions(
      connection,
      { publicKey: payer.publicKey, signTransaction: sign },
      [ix],
    ).catch((e: unknown) => e);
    expect((error as Error).message).toContain("NotAdmin");
    expect(sign).not.toHaveBeenCalled();
  });

  it("does not simulate separately on an Ephemeral Rollup", async () => {
    const connection = fakeConnection();
    vi.spyOn(connection, "sendRawTransaction").mockResolvedValue("er-sig");
    await sendInstructions(connection, keypairSigner(payer), [ix], {
      executedOnSend: true,
    });
    expect(connection.simulateTransaction).not.toHaveBeenCalled();
  });

  it("maps a refused signature to WALLET_UNAVAILABLE", async () => {
    const connection = fakeConnection();
    const refusing = {
      publicKey: payer.publicKey,
      signTransaction: () => Promise.reject(new Error("User rejected")),
    };
    const error: unknown = await sendInstructions(connection, refusing, [
      ix,
    ]).catch((e: unknown) => e);
    expect(isAppError(error) && error.code).toBe("WALLET_UNAVAILABLE");
  });
});
