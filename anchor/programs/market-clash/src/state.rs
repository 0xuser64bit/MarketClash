use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ClashError;
use crate::game::assets::ASSET_COUNT;
use crate::game::cards::rarity;
use crate::game::scoring::{match_winner, position_pnl, roll_event, MarketEvent};

/// Global settings, one per program.
#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    /// Base for card metadata JSON, e.g. `https://marketclash.example/cards`.
    #[max_len(MAX_BASE_URI_LEN)]
    pub metadata_base_uri: String,
    /// ER validators a match may be delegated to. Default (zero) entries are unused.
    pub allowed_validators: [Pubkey; MAX_VALIDATORS],
    pub cards_minted: u64,
    pub matches_created: u64,
    pub bump: u8,
}

impl Config {
    pub fn allows_validator(&self, validator: &Pubkey) -> bool {
        *validator != Pubkey::default() && self.allowed_validators.contains(validator)
    }
}

/// Per-wallet profile: rating, record and starter-pack claims.
#[account]
#[derive(InitSpace)]
pub struct Profile {
    pub authority: Pubkey,
    pub rating: u32,
    pub wins: u32,
    pub losses: u32,
    pub draws: u32,
    pub matches_played: u32,
    pub cards_minted: u32,
    /// Bit `n` set once starter slot `n` has been claimed.
    pub starter_claimed: u8,
    /// Sum of match PnL across settled matches, in cents.
    pub total_pnl_cents: i64,
    pub created_at: i64,
    pub bump: u8,
}

/// Onchain identity of one card NFT. The Token-2022 mint holds the metadata; this PDA binds
/// the mint to a template the program can trust.
#[account]
#[derive(InitSpace)]
pub struct Card {
    pub mint: Pubkey,
    pub asset: u8,
    pub rarity: u8,
    pub serial: u64,
    /// 0 = starter pack, 1 = match reward.
    pub origin: u8,
    pub minted_by: Pubkey,
    pub minted_at: i64,
    pub bump: u8,
}

pub const ORIGIN_STARTER: u8 = 0;
pub const ORIGIN_REWARD: u8 = 1;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum MatchStatus {
    /// Created, waiting for an opponent (base layer).
    Open,
    /// Both seats filled; delegation follows in the join transaction.
    Ready,
    /// On the ER, waiting for the VRF callback.
    AwaitingSeed,
    /// Rounds in progress on the ER.
    Active,
    /// All rounds settled; ready to commit and undelegate.
    Finished,
    /// Randomness never arrived; stakes are refunded and nothing is rated.
    Voided,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, InitSpace)]
pub enum Phase {
    Commit,
    Window,
    Reveal,
    Done,
}

#[derive(
    AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, Default, PartialEq, Eq, InitSpace,
)]
pub struct CardSnapshot {
    pub mint: Pubkey,
    pub asset: u8,
    pub rarity: u8,
}

pub const MOVE_PENDING: u8 = 0;
pub const MOVE_REVEALED: u8 = 1;
pub const MOVE_FORFEITED: u8 = 2;

#[derive(
    AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, Default, PartialEq, Eq, InitSpace,
)]
pub struct Move {
    pub card: u8,
    pub direction: u8,
    pub state: u8,
}

pub const NO_WINNER: u8 = u8::MAX;
pub const DRAW: u8 = 2;

/// One 1v1 match. Delegated to an ER from join until it finishes, so it stays well under
/// the 10 KiB commit limit.
#[account]
#[derive(InitSpace)]
pub struct Match {
    pub creator: Pubkey,
    pub nonce: u64,
    /// Program-wide serial assigned at creation. A joiner names it, so a match cancelled and
    /// re-created under the same address with new terms cannot be joined by mistake.
    pub match_id: u64,
    pub bump: u8,
    pub vault_bump: u8,
    pub status: MatchStatus,
    pub validator: Pubkey,
    /// Only this wallet may join; default = open to anyone.
    pub invited: Pubkey,
    pub stake_lamports: u64,
    pub window_secs: u16,
    pub created_at: i64,
    pub players: [Pubkey; SEATS],
    /// Per-match hot keys that may act for each seat on the ER.
    pub session_keys: [Pubkey; SEATS],
    pub loadouts: [[CardSnapshot; LOADOUT_SIZE]; SEATS],
    pub seed: [u8; 32],
    pub vrf_nonce: u64,
    pub vrf_requested_at: i64,
    pub delegated_at: i64,
    pub events: [u8; ROUNDS],
    pub round: u8,
    pub phase: Phase,
    pub phase_deadline: i64,
    pub window_end: i64,
    pub commitments: [[u8; 32]; SEATS],
    pub committed: [bool; SEATS],
    pub moves: [[Move; ROUNDS]; SEATS],
    pub start_prices: [[i64; ASSET_COUNT]; ROUNDS],
    pub end_prices: [[i64; ASSET_COUNT]; ROUNDS],
    pub round_pnl: [[i64; ROUNDS]; SEATS],
    pub totals: [i64; SEATS],
    pub round_wins: [u8; SEATS],
    /// Bit `n` set once loadout card `n` has been played.
    pub cards_used: [u8; SEATS],
    pub winner: u8,
    pub finished_at: i64,
    pub settled: bool,
    pub reward_claimed: bool,
}

impl Match {
    /// The seat a signer acts for: its wallet or its session key.
    pub fn seat_of(&self, signer: &Pubkey) -> Result<usize> {
        (0..SEATS)
            .find(|&seat| self.players[seat] == *signer || self.session_keys[seat] == *signer)
            .ok_or_else(|| error!(ClashError::NotAPlayer))
    }

    pub fn is_player(&self, key: &Pubkey) -> bool {
        self.players.contains(key)
    }

    /// Randomness arrived: roll every round's market event and open round one.
    pub fn start(&mut self, seed: [u8; 32], now: i64) {
        self.seed = seed;
        for round in 0..ROUNDS {
            self.events[round] = roll_event(&seed, round as u8) as u8;
        }
        self.status = MatchStatus::Active;
        self.round = 0;
        self.open_commit_phase(now);
    }

    fn open_commit_phase(&mut self, now: i64) {
        self.phase = Phase::Commit;
        self.phase_deadline = now.saturating_add(COMMIT_SECS);
        self.window_end = 0;
        self.commitments = [[0; 32]; SEATS];
        self.committed = [false; SEATS];
    }

    fn open_window(&mut self, now: i64, prices: [i64; ASSET_COUNT]) {
        let round = self.round as usize;
        self.start_prices[round] = prices;
        self.phase = Phase::Window;
        self.window_end = now.saturating_add(i64::from(self.window_secs));
        self.phase_deadline = self.window_end;
        for seat in 0..SEATS {
            if !self.committed[seat] {
                self.moves[seat][round].state = MOVE_FORFEITED;
            }
        }
    }

    fn open_reveal(&mut self, now: i64, prices: [i64; ASSET_COUNT]) {
        self.end_prices[self.round as usize] = prices;
        self.phase = Phase::Reveal;
        self.phase_deadline = now.saturating_add(REVEAL_SECS);
    }

    pub fn record_commit(&mut self, seat: usize, commitment: [u8; 32]) -> Result<()> {
        require!(self.phase == Phase::Commit, ClashError::WrongPhase);
        require!(!self.committed[seat], ClashError::AlreadyCommitted);
        self.commitments[seat] = commitment;
        self.committed[seat] = true;
        Ok(())
    }

    /// Checks a reveal against the stored commitment and records the move.
    pub fn record_reveal(
        &mut self,
        match_key: &Pubkey,
        seat: usize,
        card: u8,
        direction: u8,
        salt: &[u8; 32],
    ) -> Result<()> {
        require!(self.phase == Phase::Reveal, ClashError::WrongPhase);
        let round = self.round as usize;
        require!(
            self.moves[seat][round].state == MOVE_PENDING,
            ClashError::AlreadyResolved
        );
        let expected = commitment_hash(match_key, self.round, seat as u8, card, direction, salt);
        require!(
            expected == self.commitments[seat],
            ClashError::CommitmentMismatch
        );
        require!(direction <= 1, ClashError::InvalidDirection);
        require!(
            (card as usize) < LOADOUT_SIZE && self.cards_used[seat] & (1 << card) == 0,
            ClashError::InvalidCard
        );
        self.cards_used[seat] |= 1 << card;
        self.moves[seat][round] = Move {
            card,
            direction,
            state: MOVE_REVEALED,
        };
        Ok(())
    }

    /// Moves the state machine forward as far as `now` and the recorded moves allow.
    /// `prices` is read lazily: only phase transitions that snapshot prices call it.
    /// Returns true if anything changed.
    pub fn progress(
        &mut self,
        now: i64,
        prices: &mut dyn FnMut() -> Result<[i64; ASSET_COUNT]>,
    ) -> Result<bool> {
        if self.status != MatchStatus::Active {
            return Ok(false);
        }
        let mut changed = false;
        loop {
            let round = self.round as usize;
            match self.phase {
                Phase::Commit => {
                    let all_committed = self.committed.iter().all(|c| *c);
                    if all_committed || now > self.phase_deadline {
                        if self.committed.iter().any(|c| *c) {
                            self.open_window(now, prices()?);
                        } else {
                            // Nobody committed: both forfeit and the round settles at once.
                            for seat in 0..SEATS {
                                self.moves[seat][round].state = MOVE_FORFEITED;
                            }
                            self.phase = Phase::Reveal;
                        }
                        changed = true;
                        continue;
                    }
                }
                Phase::Window => {
                    if now >= self.window_end {
                        // A late close would let whoever calls choose the exit price, so a
                        // snapshot taken after the grace period scores the round flat.
                        let end = if now > self.window_end.saturating_add(END_GRACE_SECS) {
                            self.start_prices[round]
                        } else {
                            prices()?
                        };
                        self.open_reveal(now, end);
                        changed = true;
                        continue;
                    }
                }
                Phase::Reveal => {
                    let resolved = |m: &Move| m.state != MOVE_PENDING;
                    let all_resolved = (0..SEATS).all(|s| resolved(&self.moves[s][round]));
                    if all_resolved || now > self.phase_deadline {
                        for seat in 0..SEATS {
                            if self.moves[seat][round].state == MOVE_PENDING {
                                self.moves[seat][round].state = MOVE_FORFEITED;
                            }
                        }
                        self.settle_round(now)?;
                        changed = true;
                        if self.status == MatchStatus::Active {
                            continue;
                        }
                    }
                }
                Phase::Done => {}
            }
            return Ok(changed);
        }
    }

    /// Ends the match without a result: stakes are refunded and nobody is rated.
    pub fn void(&mut self, now: i64) {
        self.status = MatchStatus::Voided;
        self.phase = Phase::Done;
        self.winner = NO_WINNER;
        self.finished_at = now;
    }

    /// A reward needs a decisive result in which both seats revealed at least one move, so
    /// a walkover against an absent (or second) wallet earns nothing.
    pub fn reward_eligible(&self) -> bool {
        let played = |seat: usize| self.moves[seat].iter().any(|m| m.state == MOVE_REVEALED);
        self.status == MatchStatus::Finished
            && usize::from(self.winner) < SEATS
            && (0..SEATS).all(played)
    }

    fn settle_round(&mut self, now: i64) -> Result<()> {
        let round = self.round as usize;
        let event = MarketEvent::from_u8(self.events[round]);
        let mut pnl = [0i64; SEATS];
        for (seat, value) in pnl.iter_mut().enumerate() {
            let played = self.moves[seat][round];
            *value = if played.state == MOVE_REVEALED {
                let card = self.loadouts[seat]
                    .get(usize::from(played.card))
                    .ok_or(ClashError::InvalidCard)?;
                let stats = rarity(card.rarity).ok_or(ClashError::InvalidCard)?;
                let asset = usize::from(card.asset);
                let start = *self.start_prices[round]
                    .get(asset)
                    .ok_or(ClashError::InvalidCard)?;
                let end = *self.end_prices[round]
                    .get(asset)
                    .ok_or(ClashError::InvalidCard)?;
                position_pnl(played.direction, start, end, stats, event)
                    .ok_or(ClashError::InvalidDirection)?
            } else {
                FORFEIT_PNL_CENTS
            };
            self.round_pnl[seat][round] = *value;
            self.totals[seat] = self.totals[seat]
                .checked_add(*value)
                .ok_or(ClashError::MathOverflow)?;
        }
        if pnl[0] != pnl[1] {
            let round_winner = if pnl[0] > pnl[1] { 0 } else { 1 };
            self.round_wins[round_winner] = self.round_wins[round_winner].saturating_add(1);
        }
        if round + 1 >= ROUNDS {
            self.phase = Phase::Done;
            self.status = MatchStatus::Finished;
            self.finished_at = now;
            self.winner = match match_winner(self.totals, self.round_wins) {
                Some(seat) => seat as u8,
                None => DRAW,
            };
        } else {
            self.round += 1;
            self.open_commit_phase(now);
        }
        Ok(())
    }
}

/// ERs only commit accounts up to 10 KiB back to Solana.
const _: () = assert!(
    8 + Match::INIT_SPACE <= 10_240,
    "Match exceeds the ER commit limit"
);

/// `sha256(match || round || seat || card || direction || salt)`; clients compute the same.
pub fn commitment_hash(
    match_key: &Pubkey,
    round: u8,
    seat: u8,
    card: u8,
    direction: u8,
    salt: &[u8; 32],
) -> [u8; 32] {
    solana_sha256_hasher::hashv(&[match_key.as_ref(), &[round, seat, card, direction], salt])
        .to_bytes()
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_800_000_000;

    fn active_match() -> Match {
        let mut m = Match {
            creator: Pubkey::new_unique(),
            nonce: 1,
            match_id: 1,
            bump: 255,
            vault_bump: 255,
            status: MatchStatus::AwaitingSeed,
            validator: Pubkey::new_unique(),
            invited: Pubkey::default(),
            stake_lamports: 0,
            window_secs: 20,
            created_at: NOW,
            players: [Pubkey::new_unique(), Pubkey::new_unique()],
            session_keys: [Pubkey::new_unique(), Pubkey::new_unique()],
            loadouts: [[CardSnapshot::default(); LOADOUT_SIZE]; SEATS],
            seed: [0; 32],
            vrf_nonce: 1,
            vrf_requested_at: NOW,
            delegated_at: NOW,
            events: [0; ROUNDS],
            round: 0,
            phase: Phase::Commit,
            phase_deadline: 0,
            window_end: 0,
            commitments: [[0; 32]; SEATS],
            committed: [false; SEATS],
            moves: [[Move::default(); ROUNDS]; SEATS],
            start_prices: [[0; ASSET_COUNT]; ROUNDS],
            end_prices: [[0; ASSET_COUNT]; ROUNDS],
            round_pnl: [[0; ROUNDS]; SEATS],
            totals: [0; SEATS],
            round_wins: [0; SEATS],
            cards_used: [0; SEATS],
            winner: NO_WINNER,
            finished_at: 0,
            settled: false,
            reward_claimed: false,
        };
        for seat in 0..SEATS {
            for (i, card) in m.loadouts[seat].iter_mut().enumerate() {
                card.asset = i as u8;
                card.rarity = 0;
            }
        }
        m.start([9; 32], NOW);
        // Pin events so the arithmetic below is predictable.
        m.events = [MarketEvent::Calm as u8; ROUNDS];
        m
    }

    fn prices(level: i64) -> [i64; ASSET_COUNT] {
        [level; ASSET_COUNT]
    }

    fn play_round(m: &mut Match, key: &Pubkey, moves: [(u8, u8); 2], end_level: i64, t: i64) {
        let salt = [3u8; 32];
        for (seat, (card, dir)) in moves.iter().enumerate() {
            let c = commitment_hash(key, m.round, seat as u8, *card, *dir, &salt);
            m.record_commit(seat, c).unwrap();
        }
        let start = prices(1_000_000);
        m.progress(t, &mut || Ok(start)).unwrap();
        assert_eq!(m.phase, Phase::Window);
        let end = prices(end_level);
        m.progress(m.window_end, &mut || Ok(end)).unwrap();
        assert_eq!(m.phase, Phase::Reveal);
        for (seat, (card, dir)) in moves.iter().enumerate() {
            m.record_reveal(key, seat, *card, *dir, &salt).unwrap();
        }
        m.progress(m.window_end + 1, &mut || panic!("no snapshot needed"))
            .unwrap();
    }

    #[test]
    fn full_match_settles_and_picks_the_bigger_portfolio() {
        let key = Pubkey::new_unique();
        let mut m = active_match();
        assert_eq!(m.status, MatchStatus::Active);
        // Price rises 0.01% each round: longs win.
        play_round(&mut m, &key, [(0, 0), (0, 1)], 1_000_100, NOW + 1);
        play_round(&mut m, &key, [(1, 0), (1, 0)], 1_000_100, NOW + 30);
        play_round(&mut m, &key, [(2, 1), (2, 0)], 1_000_100, NOW + 60);
        assert_eq!(m.status, MatchStatus::Finished);
        assert_eq!(m.round_pnl[0], [2_000, 2_000, -2_000]);
        assert_eq!(m.round_pnl[1], [-2_000, 2_000, 2_000]);
        assert_eq!(m.totals, [2_000, 2_000]);
        assert_eq!(m.round_wins, [1, 1]);
        assert_eq!(m.winner, DRAW);
    }

    #[test]
    fn missing_commit_forfeits_after_deadline() {
        let key = Pubkey::new_unique();
        let mut m = active_match();
        let salt = [1u8; 32];
        m.record_commit(0, commitment_hash(&key, 0, 0, 0, 0, &salt))
            .unwrap();
        assert!(!m.progress(NOW + 5, &mut || Ok(prices(1))).unwrap());
        m.progress(NOW + COMMIT_SECS + 1, &mut || Ok(prices(1_000_000)))
            .unwrap();
        assert_eq!(m.phase, Phase::Window);
        assert_eq!(m.moves[1][0].state, MOVE_FORFEITED);
        m.progress(m.window_end, &mut || Ok(prices(1_000_000)))
            .unwrap();
        m.record_reveal(&key, 0, 0, 0, &salt).unwrap();
        m.progress(m.window_end, &mut || panic!()).unwrap();
        assert_eq!(m.round, 1);
        assert_eq!(m.round_pnl[0][0], 0);
        assert_eq!(m.round_pnl[1][0], FORFEIT_PNL_CENTS);
        assert_eq!(m.round_wins, [1, 0]);
    }

    #[test]
    fn nobody_committing_settles_the_round_immediately() {
        let mut m = active_match();
        m.progress(NOW + COMMIT_SECS + 1, &mut || panic!("no prices needed"))
            .unwrap();
        assert_eq!(m.round, 1);
        assert_eq!(m.phase, Phase::Commit);
        assert_eq!(m.totals, [FORFEIT_PNL_CENTS, FORFEIT_PNL_CENTS]);
    }

    #[test]
    fn reveal_rejects_tampering_reuse_and_double_reveal() {
        let key = Pubkey::new_unique();
        let mut m = active_match();
        let salt = [5u8; 32];
        for seat in 0..SEATS {
            m.record_commit(seat, commitment_hash(&key, 0, seat as u8, 1, 0, &salt))
                .unwrap();
        }
        assert!(m.record_commit(0, [0; 32]).is_err(), "double commit");
        m.progress(NOW + 1, &mut || Ok(prices(1_000_000))).unwrap();
        assert!(
            m.record_reveal(&key, 0, 1, 0, &salt).is_err(),
            "window still open"
        );
        m.progress(m.window_end, &mut || Ok(prices(1_000_000)))
            .unwrap();
        assert!(m.record_reveal(&key, 0, 2, 0, &salt).is_err(), "other card");
        assert!(m.record_reveal(&key, 0, 1, 1, &salt).is_err(), "other side");
        assert!(
            m.record_reveal(&Pubkey::new_unique(), 0, 1, 0, &salt)
                .is_err(),
            "other match"
        );
        m.record_reveal(&key, 0, 1, 0, &salt).unwrap();
        assert!(m.record_reveal(&key, 0, 1, 0, &salt).is_err(), "twice");
        m.record_reveal(&key, 1, 1, 0, &salt).unwrap();
        m.progress(m.window_end, &mut || panic!()).unwrap();
        // Round two: card 1 is spent.
        for seat in 0..SEATS {
            m.record_commit(seat, commitment_hash(&key, 1, seat as u8, 1, 0, &salt))
                .unwrap();
        }
        m.progress(m.phase_deadline, &mut || Ok(prices(1_000_000)))
            .unwrap();
        m.progress(m.window_end, &mut || Ok(prices(1_000_000)))
            .unwrap();
        assert!(m.record_reveal(&key, 0, 1, 0, &salt).is_err(), "card reuse");
    }

    #[test]
    fn match_events_follow_the_published_odds() {
        const SEEDS: u32 = 3_000;
        let mut counts = [0u32; 5];
        for i in 0..SEEDS {
            let mut seed = [0u8; 32];
            seed[..4].copy_from_slice(&i.to_le_bytes());
            let mut m = active_match();
            m.start(seed, NOW);
            for event in m.events {
                counts[usize::from(event)] += 1;
            }
        }
        // 9,000 events: 30/18/18/18/16% -> 2700/1620/1620/1620/1440.
        let expected = [2_700i64, 1_620, 1_620, 1_620, 1_440];
        for (count, expected) in counts.iter().zip(expected) {
            assert!(
                (i64::from(*count) - expected).abs() < 250,
                "event odds drifted: {counts:?}"
            );
        }
    }

    #[test]
    fn seat_lookup_accepts_wallets_and_session_keys_only() {
        let m = active_match();
        assert_eq!(m.seat_of(&m.players[1]).unwrap(), 1);
        assert_eq!(m.seat_of(&m.session_keys[0]).unwrap(), 0);
        assert!(m.seat_of(&Pubkey::new_unique()).is_err());
    }
}
