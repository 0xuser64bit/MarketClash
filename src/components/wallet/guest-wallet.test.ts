// @vitest-environment node
import type { PublicKey } from "@solana/web3.js";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { describe, expect, it } from "vitest";
import { GUEST_STORAGE_KEY, GuestWalletAdapter } from "./guest-wallet";

function memoryStore() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

describe("GuestWalletAdapter", () => {
  it("creates a key once and restores it on reconnect", async () => {
    const store = memoryStore();
    const wallet = new GuestWalletAdapter({
      cluster: "devnet",
      store: () => store,
    });
    await wallet.connect();
    const first = wallet.publicKey;
    expect(first).not.toBeNull();
    expect(store.map.has(GUEST_STORAGE_KEY)).toBe(true);

    await wallet.disconnect();
    expect(wallet.publicKey).toBeNull();
    const again = new GuestWalletAdapter({
      cluster: "devnet",
      store: () => store,
    });
    await again.connect();
    expect(again.publicKey?.equals(first as PublicKey)).toBe(true);
  });

  it("adds its signature without dropping other signers", async () => {
    const wallet = new GuestWalletAdapter({
      cluster: "devnet",
      store: () => memoryStore(),
    });
    await wallet.connect();
    const payer = wallet.publicKey as PublicKey;
    const extra = Keypair.generate();
    const tx = new Transaction({
      feePayer: payer,
      blockhash: "11111111111111111111111111111111",
      lastValidBlockHeight: 1,
    }).add(
      SystemProgram.transfer({
        fromPubkey: extra.publicKey,
        toPubkey: payer,
        lamports: 1,
      }),
    );
    tx.partialSign(extra);
    const signed = await wallet.signTransaction(tx);
    expect(signed.verifySignatures()).toBe(true);
  });

  it("announces its key on every connect, even when already connected", async () => {
    const wallet = new GuestWalletAdapter({
      cluster: "devnet",
      store: () => memoryStore(),
    });
    const seen: string[] = [];
    wallet.on("connect", (key) => seen.push(key.toBase58()));
    await wallet.connect();
    await wallet.connect();
    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(seen[1]);
  });

  it("refuses to sign while disconnected", async () => {
    const wallet = new GuestWalletAdapter({
      cluster: "devnet",
      store: () => memoryStore(),
    });
    await expect(wallet.signTransaction(new Transaction())).rejects.toThrow();
  });

  it("refuses to work on mainnet", async () => {
    const store = memoryStore();
    const wallet = new GuestWalletAdapter({
      cluster: "mainnet-beta",
      store: () => store,
    });
    expect(wallet.readyState).toBe(WalletReadyState.Unsupported);
    await expect(wallet.connect()).rejects.toThrow("only works on devnet");
    expect(store.map.size).toBe(0);
  });

  it("refuses to connect when the RPC does not serve a test cluster", async () => {
    const store = memoryStore();
    const wallet = new GuestWalletAdapter({
      cluster: "devnet",
      store: () => store,
      verifyCluster: () => Promise.reject(new Error("mainnet genesis")),
    });
    await expect(wallet.connect()).rejects.toThrow("only works on devnet");
    expect(store.map.size).toBe(0);
  });

  it("makes a second caller wait for the connect in flight", async () => {
    const wallet = new GuestWalletAdapter({
      cluster: "devnet",
      store: () => memoryStore(),
    });
    const first = wallet.connect();
    expect(wallet.connecting).toBe(true);
    await wallet.connect();
    expect(wallet.publicKey).not.toBeNull();
    await first;
    expect(wallet.connecting).toBe(false);
  });

  it("refuses to connect without browser storage rather than lose the key", async () => {
    const wallet = new GuestWalletAdapter({
      cluster: "devnet",
      store: () => null,
    });
    await expect(wallet.connect()).rejects.toThrow("local storage");
    expect(wallet.publicKey).toBeNull();
  });
});
