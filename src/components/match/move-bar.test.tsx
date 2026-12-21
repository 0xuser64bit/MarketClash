import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { DIRECTION_SHORT, type Direction } from "@/lib/rules";
import { MoveBar, describeMove } from "./move-bar";

const CARDS = [
  { asset: 0, rarity: 0 },
  { asset: 1, rarity: 2 },
  { asset: 2, rarity: 0 },
];

function Harness({ onLockIn }: { onLockIn: () => void }) {
  const [card, setCard] = useState<number | null>(null);
  const [direction, setDirection] = useState<Direction | null>(null);
  return (
    <MoveBar
      round={1}
      rounds={3}
      cards={CARDS}
      played={new Set([0])}
      card={card}
      onCard={setCard}
      direction={direction}
      onDirection={setDirection}
      onLockIn={onLockIn}
      busy={false}
      secondsLeft={12}
    />
  );
}

describe("MoveBar", () => {
  it("restates the order on the button once a card and a side are chosen", () => {
    const onLockIn = vi.fn();
    render(<Harness onLockIn={onLockIn} />);
    expect(
      screen.getByRole("heading", { name: "Round 2 of 3" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Pick a card and a side" }),
    ).toBeDisabled();

    fireEvent.click(screen.getByRole("radio", { name: "BTC Epic, 40×" }));
    // The side fieldset names the card picked in the arena.
    expect(
      screen.getByRole("group", { name: /BTC 40× · call the side/ }),
    ).toBeInTheDocument();
    const short = screen.getByRole("radio", { name: "Short" });
    expect(short).toHaveAccessibleDescription("Wins if the price falls");
    fireEvent.click(short);
    const lock = screen.getByRole("button", {
      name: "Lock in BTC short at 40×",
    });
    fireEvent.click(lock);
    expect(onLockIn).toHaveBeenCalledOnce();
  });

  it("keeps played cards out of reach", () => {
    render(<Harness onLockIn={() => {}} />);
    expect(
      screen.getByRole("radio", { name: "SOL Common, 20×, played" }),
    ).toBeDisabled();
  });

  it("says it is locking in while the commit is in flight", () => {
    render(
      <MoveBar
        round={0}
        rounds={3}
        cards={CARDS}
        played={new Set()}
        card={1}
        onCard={() => {}}
        direction={DIRECTION_SHORT}
        onDirection={() => {}}
        onLockIn={() => {}}
        busy
        secondsLeft={null}
      />,
    );
    expect(screen.getByRole("button", { name: "Locking in…" })).toBeDisabled();
    expect(
      screen.getByRole("group", { name: "Card to play" }),
    ).toBeInTheDocument();
  });

  it("describes a move in the player's words", () => {
    expect(describeMove({ asset: 2, rarity: 3 }, DIRECTION_SHORT)).toBe(
      "ETH short at 50×",
    );
  });
});
