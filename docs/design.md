# Design

Market Clash is a duel on a live market: two players, three hidden calls, one price line,
a result anyone can verify. The interface should feel like a well-kept white trading desk
with printed cards on it. It should be quiet, exact and fast, and the money should be the
only loud thing.

This page is the reference for every screen. Tokens live in `src/app/globals.css`.

## Principles

1. **Colour is money.** Green means long or gain, red means short or loss, and nothing
   else uses them. Each asset has one ink colour for its cards and its chart line. Gold
   marks Legendary. Every other surface is ink on white.
2. **Rules, not boxes.** Sections are separated by hairlines and space. A border means
   "this is one object you act on" (a form, a dialog, a card), not decoration.
3. **Paper is precious.** Cards are the only printed objects on the desk, and the
   primary action of a screen is a solid ink button. One ink button per view.
4. **Figures are tape.** Prices, PnL, timers, ratings, addresses and hashes are set in
   the monospace face with tabular digits, so columns line up and numbers do not jitter.
5. **Say what happens.** Copy names the effect ("Creates the match and escrows 0.05 SOL"),
   never a slogan. Every signature is preceded by its cluster, payer and effect.
6. **Motion confirms, it does not decorate.** A card lifts when picked, a result prints
   when it lands. Nothing loops, glows or floats. `prefers-reduced-motion` turns
   transitions off.

## Tokens

### Colour

| Token                                       | Value                           | Use                                                  |
| ------------------------------------------- | ------------------------------- | ---------------------------------------------------- |
| `sunken`                                    | `#f3f1ec`                       | Wells: the arena, inputs                             |
| `ground`                                    | `#ffffff`                       | The page                                             |
| `raised`                                    | `#fbfaf8`                       | Notices, dialogs, hover fills                        |
| `line`, `line-strong`                       | `#e7e3db`, `#c9c3b7`            | Hairlines; borders of things you act on              |
| `ink`, `ink-2`, `ink-3`                     | `#181613` → `#756f65`           | Text, strongest first (all pass WCAG AA)             |
| `paper`, `paper-bright`                     | `#f1eadb`, `#faf5eb`            | Cards and their printed surface                      |
| `paper-ink`                                 | `#1b1915`                       | Text on paper                                        |
| `action`, `action-hover`                    | `#181613`, `#2d2923`            | The primary action and its hover                     |
| `action-ink`                                | `#ffffff`                       | Text on the primary action                           |
| `gain`, `loss`                              | `#147a4a`, `#c0392b`            | Long and gain, short and loss                        |
| `gold`                                      | `#9a6b16`                       | Legendary, and warnings that need attention          |
| `gain-bright`, `loss-bright`, `gold-bright` | `#4ade9a`, `#ff7a6b`, `#e8c374` | The same money inks lifted for text on the ink stage |

These are the only named colours (shadows and the dialog scrim are black at low alpha):
`globals.css` switches Tailwind's default palette off
(`--color-*: initial`), so `bg-violet-500` or `text-white` generate nothing. Use opacity
modifiers sparingly (`border-loss/45`, `bg-loss/10`); never introduce a new hex value in a
component. The two places that cannot read CSS repeat the tokens and must stay in step:
the arena (`DESK` in `arena-scene.ts`) and the card art (`CARD_PAPER` in `card-art.ts`).

### Type

Three voices, all system fonts so builds stay offline (ADR 0002):

| Voice | Class        | Stack (first match wins)                     | Use                               |
| ----- | ------------ | -------------------------------------------- | --------------------------------- |
| Serif | `font-serif` | Iowan Old Style, Palatino, Palladio, Georgia | Titles, results, card faces       |
| Sans  | `font-sans`  | system-ui, Segoe UI, Roboto                  | Instructions, controls, body text |
| Mono  | `figure`     | SF Mono, Cascadia Mono, Menlo, Consolas      | Prices, PnL, timers, keys, hashes |

- `caps` is the small uppercase label above a figure, the voice of a statement header.
- `figure` is a utility, not a font token: the monospace face (`font-mono`) with
  tabular, slashed-zero digits.
- Titles use the serif at regular weight and tight leading; do not bold the serif.
- Headings and prose wrap `pretty` (set in the base layer): headings here are phrases,
  so they keep their natural breaks and never end on a lone word. `balance` would even
  out line widths by splitting a phrase.
- Copy is sentence case, in the second person, with typographic marks: `’` for
  apostrophes, `…` for anything still happening ("Locking in…") and for placeholders.
  The wordmark is `translate="no"`.

### Shape, depth and motion

- Radius: `rounded-xs` (2 px) for marks, `rounded-sm` (4 px) for controls and dialogs,
  `rounded-card` (10 px) only for cards.
- Shadow: a soft `shadow-card` under cards and the result slip, which sit on the desk;
  `shadow-lift` under dialogs and menus. Nothing else casts a shadow.
- `animate-deal`: a card dealt onto the desk (560 ms, once). `animate-card-flip-in`:
  a card landing face-up after a 3D flip (loadout slots, reward reveals).
  `animate-reward-pop`: the result rising with a soft overshoot (640 ms, once), and
  `animate-halo`: one gold ring blooming behind a freshly minted reward card.
- Celebration: at the final whistle the room sees weather — printed-paper confetti for
  a win, a sparse ticker drizzle for a loss, nothing for a draw or a void. The pieces
  are derived from the match address, so every screen sees the same sky; it plays once,
  fades and unmounts, and reduced motion skips it entirely.
- Loading: the `Loader` plots the mark itself. A hairline tape draws in, the price line
  traces the M with a live nib, then a short ink pulse keeps quoting along the finished
  line. The loader is only the mark: no visible copy, with status text kept for screen
  readers. The mark belongs to page-level waits: `Splash` plays it big once on first
  load before CSS dismisses it, `PageLoader` draws it smaller inside the content area
  for route loading and the arena boot — the header and footer stay in place — and
  `PageGate` centres the same field while a page waits on a Solana read. A panel
  waiting on data uses `Reading` instead: a caps label over a hairline quoting one
  ink segment, never the mark. The arena field dissolves over 360 ms while the canvas
  settles in over 480 ms. Reduced motion shows the completed mark without the pulse,
  stills the sweep and skips the splash. An arena that is not up after 12 s swaps the
  mark for one plain sentence and a `Reload the page` button; if it finishes late, the
  board replaces them.
- Easing: `ease-out`, redefined as `cubic-bezier(0.2, 0.7, 0.2, 1)` (Tailwind's default is
  flatter), 150 ms for state changes.
- Focus: a 2 px ink outline, offset 2 px, on every focusable element.

## Components

| Component       | File                                      | Notes                                                                                                                           |
| --------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `Button`        | `src/components/ui/button.tsx`            | `primary` (solid ink), `secondary`, `quiet`, `danger`                                                                           |
| `Modal`         | `src/components/ui/modal.tsx`             | Native `<dialog>`, hairline border, `shadow-lift`                                                                               |
| `SigningNote`   | `src/components/ui/signing-note.tsx`      | Cluster, fee payer and effect before every signature                                                                            |
| `ErrorFallback` | `src/components/error-fallback.tsx`       | Digest only; reassures that onchain state is intact                                                                             |
| `Wordmark`      | `src/components/site/wordmark.tsx`        | Rising price-line M on a hairline tape, then the serif name                                                                     |
| `Loader`        | `src/components/site/loader.tsx`          | The mark plotting itself, page level only; sr-only status                                                                       |
| `Reading`       | `src/components/site/loader.tsx`          | Panel-level wait: caps label over a sweeping hairline                                                                           |
| `PageLoader`    | `src/components/site/page-loader.tsx`     | Small mark field in the content area; `PageGate` for data waits, `Splash` once on first load                                    |
| `NavLinks`      | `src/components/site/nav-links.tsx`       | `aria-current` on the section; wrap in `Suspense`                                                                               |
| `Sparkline`     | `src/components/ui/sparkline.tsx`         | Real price data only; no axes; flat series sit mid-height                                                                       |
| `CardImage`     | `src/components/cards/card-image.tsx`     | The printed card for a template, alt names grade and leverage; loads eagerly over a paper fill so cards never arrive blank      |
| `TiltCard`      | `src/components/cards/tilt-card.tsx`      | Cards tip towards the pointer in preserve-3d with visible paper thickness and a sheen; reduced motion flattens it               |
| `WalletButton`  | `src/components/wallet/wallet-button.tsx` | Picker dialog and account menu                                                                                                  |
| `Segmented`     | `src/components/ui/segmented.tsx`         | A few options, all visible: a radio group of joined segments                                                                    |
| `Notice`        | `src/components/ui/notice.tsx`            | A state to act on, on a coloured left rule; errors are alerts                                                                   |
| `Panel`         | `src/components/lobby/panel.tsx`          | A named section: serif heading on a hairline, never a box                                                                       |
| `CardPicker`    | `src/components/cards/card-picker.tsx`    | Checkboxes drawn as cards; picks fly into three slots and flip face-up there; grid cards lift, ring and number                  |
| `MoveBar`       | `src/components/match/move-bar.tsx`       | The order ticket beside the arena: the side, and a button that restates the order; cards are picked on the board                |
| `ResultSlip`    | `src/components/match/result-slip.tsx`    | Serif result, each seat's total as a ledger line; pops in with `animate-reward-pop`                                             |
| `Celebration`   | `src/components/match/celebration.tsx`    | Confetti for a win, ticker drizzle for a loss; deterministic per match, once, reduced-motion off                                |
| `ProofPanel`    | `src/components/match/proof-panel.tsx`    | Where the match lives and the transactions this browser sent from it, as two receipts; its own page at `/match/[address]/proof` |

## Layout and shell

- **One column.** Every page sits in `shell`: at most 78 rem wide, with a 1.25 rem gutter
  (2 rem from 40 rem up). Pages lay out their own grids inside it.
- **Header.** The mark (an M drawn as a rising price line over a hairline tape) and the
  serif wordmark, the three sections with the current one underlined at the header's
  rule, a gold `Devnet` label and the wallet. On small screens the sections become a tab
  row under the header.
- **Wallet.** Disconnected, it is a `secondary` button in the header so the page keeps its
  one ink button; the picker leads with the guest wallet's one-line explanation.
  Connected, it is the key in monospace with a menu (copy, explorer, disconnect) that
  closes on Escape or a click outside.
- **Footer.** What this is and where it runs: the program address, the MagicBlock pieces
  and the source.
- **Not found.** A real 404 that points back to the lobby.

## Landing

The landing is the one place the desk turns over: the opening and proof bands sit on
ink, the round and card sections on paper. It argues with things you can play instead of
paragraphs — copy stays to a sentence per claim.

1. **Hero.** Huge serif thesis ("Two players. Three calls. One live market.") on an ink
   stage with a faint market grid, a drawn price trace and a hand of three real cards
   (SOL Legendary, BTC Epic, ETH Rare) fanned in preserve-3d. The deck follows a mouse
   pointer a few degrees and each card lifts on hover; reduced motion keeps the fan
   still. One inverse paper button, one quiet link, three facts.
2. **Tape.** Live oracle prices with the last 30 seconds as a sparkline, read from the
   rollup every second. Six cells on a hairline grid under the hero.
3. **Round demo.** A real worked round: pick one of three cards, call long or short, lock
   it in. The move seals face-down, the price line draws, the VRF market event arrives
   and the card flips back stamped LONG/SHORT beside a PnL computed by
   `positionPnlCents` (the program's own rules). Reduced motion jumps straight to the
   scored state.
4. **Cards.** One asset in all four printing grades, fanned in 3D coverflow. Hover, tap
   or the grade buttons bring a card forward; the ledger beside it shows that grade's
   leverage, stop-loss and reward odds.
5. **Proof.** On ink, three receipts from the program (sealed commitments, VRF rolls,
   settlement on Solana) and live counters read from its config account.
6. **Close.** A giant serif "Three free cards are waiting." with the starter hand dealt
   off the bottom edge and the one ink action.

## Lobby

The lobby is a full-width desk, not a dashboard: open seats first, then the new-match
builder spanning the page. Your matches live on the profile page so the lobby stays on
the next match.

- **First visit.** Two numbered steps (connect, then claim), each trimmed to a line,
  beside the three Common cards dealt as a fanned hand. The guest wallet is one click
  and needs no install.
- **Record.** Rating, record, total PnL, cards and balance as a strip of figures between
  two rules. Only PnL is coloured.
- **New match** reads top to bottom as the decisions it asks for: loadout, opponent,
  terms. The loadout shows three card-shaped slots above the grid; a picked card flies
  from the grid into the next slot and flips face-up there (reduced motion shows it in
  place), and the slot order is the round order. Opponent is three labelled tiles
  (House bot, Anyone, Invite) with one-line hints; Invite reveals the wallet field.
  Terms are tactile radio chips in a sunken tray. A compact ledger line restates the
  match (best of three, opponent, window, stake, nearest rollup and latency), then the
  ink button and the signing note.
- **Open seats** span the page above the builder: each row shows the creator's three
  cards as thumbnails, stake, window, creator and their loadout in one line, with Join
  at the end. Joining opens a dialog with their cards first, since the loadout is public
  once locked, and the same loadout picker.
- **Your matches** live on the profile page, where they say how each ended from the
  player's seat (`matchSummary`): Won and Lost in gain and loss with the total, and gold
  "To settle" for a finished match nobody has settled yet.

## Match room

The room is a wide desk: the arena on the left and one ticket rail on the right, so the
board never takes the whole page and the edge is never dead space. On phones the rail
drops below the arena. The proof lives on its own page.

- **Header.** The match number in serif, a live/final status tag, the way back to the
  lobby, the terms in one line, and a quiet link to the proof.
- **Move ticket.** The card is picked in the arena and nowhere else. The rail asks only
  for the side — Long takes the gain colour, Short the loss colour — and one ink button
  restates the order ("Lock in JUP short at 50×") so nothing is locked in by surprise.
  The loadout is mirrored as screen-reader radios, so the canvas is never the only way
  to choose. A single line notes that the move is sealed until the window closes.
- **Phase ticket.** While a move is locked, the window is open or the reveal is running
  (or for a spectator), the rail carries the phase, its large countdown and one
  sentence — no duplicated event or move copy.
- **Waiting.** A small fan of dark card backs, one sentence on who the seat is for, and
  Join when the viewer can take it.
- **Result.** At the whistle the room sees weather (Celebration): paper confetti for a
  win, a ticker drizzle for a loss, then the slip rises with `animate-reward-pop` —
  "You won" in serif, each seat's total in the ledger with the viewer first, then
  settle, claim or play again. A winner's reward is a gold rule around a sealed paper
  card, the odds as one bar split by printing grade, and the claim as the one ink
  button. The claim is pressable as soon as the rollup shows the win: it waits for the
  result to land on Solana, then settles and mints in one transaction, and the minted
  card pops in place of the sealed one behind one gold halo.
- **Proof** has its own page (`/match/[address]/proof`): two receipts on a wide desk —
  the match's location (gain dot when on the rollup), figures and explorer links on the
  left, and every transaction this browser sent from the match room on the right with its time and link. A
  failure stays in the tape in loss red.
- **Dead ends** (a bad address, a cancelled match) say what happened and offer one way
  back.

## Arena

The Phaser arena (`src/game/scenes/arena-scene.ts`) is a sunken well on the desk. A canvas
cannot read CSS, so `DESK` in the scene repeats the tokens; keep the two in step.

- **Type.** The same three voices as the page: serif for the round and the result, sans
  for instructions, mono for names, money and seconds. Nothing is set below 12 canvas
  pixels, and the running totals and the seconds left are set at 36 or more.
- **Cards** are the real printed cards, loaded from `public/cards` as textures (headless
  tests fall back to the procedural card). A face-down card shows dark stock with a foil
  lattice and monogram, and nothing to read. Played cards fade to 62%. A pickable card
  swells towards the pointer; the picked card lifts inside an ink ring. When a move
  locks in, the card leaps to the centre of the arena, grows to twice its size and flips
  front-back-front-back inside an orbiting side-coloured ring with gold ticks, then
  slams back into its slot face-up with a short camera shake, a stamp pop and an impact
  ring. Reduced motion (and headless) stamps it in place. A card that comes into play at
  reveal pulses with a ring in its round's money colour.
- **Time** is a rule under the header that shortens as the phase runs out, turning loss
  red in its last quarter, with the seconds in mono.
- **Chart.** Hairlines, a dashed zero line like a ledger's, each asset in its colour and
  the picked one heavier, with a mono legend.
- **Result.** A band across the chart, so both final hands stay in view around it.

## Collection and leaderboard

- **Collection** is a binder: a printing-grade filter that carries each grade's count
  ("Rare 1"), then the printed cards with their serial, origin (Starter or Reward), name,
  leverage and a link to the mint. An empty grade says how often a reward card is that
  grade, so an empty shelf reads as something to win.
- **Leaderboard** is a ranked ledger: rank in mono, the player's key, rating, record,
  total PnL in gain or loss, and cards minted. The connected player's row is raised and
  marked `aria-current`. On small screens the record and cards columns drop so PnL stays
  in view.
- **Segmented controls** never wrap a label: a control too wide for its column scrolls
  sideways.

## Cards

Cards are the collectible and the hero of every screen, so they are the one place the
design is ornate, and every ornament means something. `cardSvg` in `src/lib/card-art.ts`
draws each template as an engraved certificate; `pnpm cards:generate` writes them to
`public/cards/`, where the onchain metadata points (ADR 0008).

| Element        | Meaning                                                                      |
| -------------- | ---------------------------------------------------------------------------- |
| Paper and ink  | Each asset prints in its own ink (`AssetInfo.ink`), like banknote colours    |
| Rosette        | A guilloché curve with per-asset parameters: the asset's fingerprint         |
| Cartouche      | The asset symbol, reverse-printed in its ink, readable at thumbnail size     |
| Corner index   | Leverage over symbol, top left and rotated bottom right, as on playing cards |
| Ledger rows    | Leverage and stop-loss, the stats the program enforces                       |
| Pips and grade | Rarity as a printing grade: four diamonds, filled to the rarity              |

Rarity adds engraving, never a new hue: Common is one rule and one rosette layer; Rare
adds an inner rule and a second layer; Epic adds a reeded band and a third; Legendary
prints its frame and a fourth layer in gold foil. On the desk, each asset uses its darker
`AssetInfo.color` (chart lines, tickers), and rarity labels run from `ink-3` to `gold`.
