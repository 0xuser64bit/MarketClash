/** The three onchain receipts the landing page shows, in one place. */
export const PROOF_STEPS = [
  {
    number: "01",
    label: "Sealed",
    title: "Moves stay hidden.",
    body: "Your call goes onchain as a SHA-256 commitment. It opens only after the price window closes, so nobody can copy it.",
    code: "commitment · 9f3a…c21e",
  },
  {
    number: "02",
    label: "Rolled",
    title: "Luck is public.",
    body: "Every round’s market event and every reward card’s grade comes from MagicBlock VRF, delivered by an authenticated callback.",
    code: "vrf · Bull Run 18% · Legendary 5%",
  },
  {
    number: "03",
    label: "Settled",
    title: "Value lands on Solana.",
    body: "Stakes sit in a program vault, cards are Token-2022 NFTs, and the rollup holds only the live match.",
    code: "program · 9XvW…QuY4",
  },
] as const;
