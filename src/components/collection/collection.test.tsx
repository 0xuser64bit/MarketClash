import { Keypair } from "@solana/web3.js";
import { describe, expect, it, vi } from "vitest";
import type { OwnedCard } from "@/chain/client";
import { sortCards } from "./collection";

// The page's hooks read the chain; only the ordering is under test here.
vi.mock("@/components/hooks/use-chain", () => ({ useOwnedCards: vi.fn() }));
vi.mock("@/chain/explorer", () => ({ addressUrl: vi.fn() }));

const card = (rarity: number, serial: number): OwnedCard => ({
  address: Keypair.generate().publicKey,
  mint: Keypair.generate().publicKey,
  tokenAccount: Keypair.generate().publicKey,
  asset: 0,
  rarity,
  serial: BigInt(serial),
  origin: 0,
  mintedBy: Keypair.generate().publicKey,
  mintedAt: 0,
});

describe("sortCards", () => {
  it("puts the rarest first, then the newest", () => {
    const cards = [card(0, 26), card(0, 29), card(2, 5), card(0, 28)];
    expect(sortCards(cards).map((c) => Number(c.serial))).toEqual([
      5, 29, 28, 26,
    ]);
  });
});
