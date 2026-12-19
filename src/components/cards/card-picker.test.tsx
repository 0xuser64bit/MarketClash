import { Keypair } from "@solana/web3.js";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { OwnedCard } from "@/chain/client";
import { CardPicker } from "./card-picker";

const card = (asset: number, serial: number): OwnedCard => ({
  address: Keypair.generate().publicKey,
  mint: Keypair.generate().publicKey,
  tokenAccount: Keypair.generate().publicKey,
  asset,
  rarity: 0,
  serial: BigInt(serial),
  origin: 0,
  mintedBy: Keypair.generate().publicKey,
  mintedAt: 0,
});

const cards = [card(0, 1), card(1, 2), card(2, 3), card(3, 4)];

function Harness() {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <CardPicker cards={cards} selected={selected} onChange={setSelected} />
  );
}

describe("CardPicker", () => {
  it("picks up to three cards, then disables the rest until one is unpicked", () => {
    render(<Harness />);
    const box = (name: string) => screen.getByRole("checkbox", { name });

    fireEvent.click(box("SOL Common #1"));
    fireEvent.click(box("BTC Common #2"));
    fireEvent.click(box("ETH Common #3"));

    expect(screen.getByText("(3/3 picked)")).toBeInTheDocument();
    expect(box("BONK Common #4")).toBeDisabled();

    fireEvent.click(box("BTC Common #2"));
    expect(box("BTC Common #2")).not.toBeChecked();
    expect(box("BONK Common #4")).toBeEnabled();
  });
});
