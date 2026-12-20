//! Round scoring: pure integer math, no floating point.
//!
//! A position is $10,000 of margin at the card's leverage, so PnL in cents equals
//! `price move in parts-per-million * leverage`. Market events (rolled from VRF) scale gains
//! or losses, then the card's stop-loss caps the downside.

use super::cards::RarityStats;

pub const DIRECTION_LONG: u8 = 0;
pub const DIRECTION_SHORT: u8 = 1;

/// Market event for a round, derived from the match's VRF seed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum MarketEvent {
    Calm = 0,
    /// Long gains doubled.
    BullRun = 1,
    /// Short gains doubled.
    BearRaid = 2,
    /// Every result doubled, before the stop-loss.
    VolatilityStorm = 3,
    /// Losses halved.
    SafeHaven = 4,
}

impl MarketEvent {
    /// Maps a uniform roll in `0..100` to the event: Calm 30, Bull Run 18, Bear Raid 18,
    /// Volatility Storm 18, Safe Haven 16.
    pub fn from_roll(roll: u8) -> Self {
        match roll {
            0..=29 => Self::Calm,
            30..=47 => Self::BullRun,
            48..=65 => Self::BearRaid,
            66..=83 => Self::VolatilityStorm,
            _ => Self::SafeHaven,
        }
    }

    pub fn from_u8(value: u8) -> Self {
        match value {
            1 => Self::BullRun,
            2 => Self::BearRaid,
            3 => Self::VolatilityStorm,
            4 => Self::SafeHaven,
            _ => Self::Calm,
        }
    }
}

/// Rolls a round's market event from the match seed. Draws a uniform value in `0..100`
/// with rejection sampling: taking a raw byte modulo 100 would bias the odds because 256
/// is not a multiple of 100.
pub fn roll_event(seed: &[u8; 32], round: u8) -> MarketEvent {
    let seed_bytes: &[u8] = seed;
    let mut attempt: u32 = 0;
    loop {
        let attempt_bytes = attempt.to_le_bytes();
        let hash = if attempt == 0 {
            solana_sha256_hasher::hashv(&[seed_bytes, b"event", &[round]])
        } else {
            solana_sha256_hasher::hashv(&[seed_bytes, b"event", &[round], &attempt_bytes])
        };
        let bytes = hash.to_bytes();
        let value = u16::from_le_bytes([bytes[0], bytes[1]]);
        // 65,000 = 650 * 100: accepting only below it leaves each residue equally likely.
        if value < 65_000 {
            return MarketEvent::from_roll((value % 100) as u8);
        }
        attempt = attempt.saturating_add(1);
    }
}

/// Signed price move from `start` to `end` in parts per million, saturating at the i64
/// range. `None` when either price is unavailable (zero or negative); callers treat that as
/// a flat market.
pub fn move_ppm(start: i64, end: i64) -> Option<i64> {
    if start <= 0 || end <= 0 {
        return None;
    }
    // |end - start| < 2^63 and * 10^6 < 2^83: no i128 overflow is possible.
    let scaled = (i128::from(end) - i128::from(start)) * 1_000_000 / i128::from(start);
    Some(scaled.clamp(i128::from(i64::MIN), i128::from(i64::MAX)) as i64)
}

/// Largest gain one position can book: 100% of the $10,000 margin, in cents.
pub const TAKE_PROFIT_CENTS: i64 = 1_000_000;

/// PnL in cents for one revealed position, always within
/// `[-stop_loss_cents, TAKE_PROFIT_CENTS]`. `None` only for an invalid direction.
/// Computed in i128, so no oracle price can make it overflow.
pub fn position_pnl(
    direction: u8,
    start: i64,
    end: i64,
    stats: &RarityStats,
    event: MarketEvent,
) -> Option<i64> {
    let moved = i128::from(move_ppm(start, end).unwrap_or(0));
    let signed = match direction {
        DIRECTION_LONG => moved,
        DIRECTION_SHORT => -moved,
        _ => return None,
    };
    let mut pnl = signed * i128::from(stats.leverage);
    match event {
        MarketEvent::Calm => {}
        MarketEvent::BullRun if direction == DIRECTION_LONG && pnl > 0 => pnl *= 2,
        MarketEvent::BearRaid if direction == DIRECTION_SHORT && pnl > 0 => pnl *= 2,
        MarketEvent::VolatilityStorm => pnl *= 2,
        MarketEvent::SafeHaven if pnl < 0 => pnl /= 2,
        _ => {}
    }
    let capped = pnl.clamp(
        -i128::from(stats.stop_loss_cents),
        i128::from(TAKE_PROFIT_CENTS),
    );
    i64::try_from(capped).ok()
}

/// Winner of a finished match from total PnL, then rounds won. `None` is a draw.
pub fn match_winner(totals: [i64; 2], round_wins: [u8; 2]) -> Option<usize> {
    if totals[0] != totals[1] {
        return Some(if totals[0] > totals[1] { 0 } else { 1 });
    }
    if round_wins[0] != round_wins[1] {
        return Some(if round_wins[0] > round_wins[1] { 0 } else { 1 });
    }
    None
}

/// Elo-style rating change for the winner (and loss for the loser), bounded to [4, 32].
pub fn rating_delta(winner_rating: u32, loser_rating: u32) -> u32 {
    let diff = i64::from(loser_rating) - i64::from(winner_rating);
    (16 + diff / 25).clamp(4, 32) as u32
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::game::cards::RARITIES;

    const COMMON: RarityStats = RARITIES[0];

    #[test]
    fn move_is_scale_free_and_signed() {
        assert_eq!(move_ppm(100_000, 100_010), Some(100));
        assert_eq!(move_ppm(5_000_000_000, 4_999_500_000), Some(-100));
        assert_eq!(move_ppm(0, 10), None);
        assert_eq!(move_ppm(10, -1), None);
    }

    #[test]
    fn long_and_short_mirror_each_other() {
        let long = position_pnl(
            DIRECTION_LONG,
            1_000_000,
            1_000_200,
            &COMMON,
            MarketEvent::Calm,
        );
        let short = position_pnl(
            DIRECTION_SHORT,
            1_000_000,
            1_000_200,
            &COMMON,
            MarketEvent::Calm,
        );
        assert_eq!(long, Some(200 * 20));
        assert_eq!(short, Some(-200 * 20));
    }

    #[test]
    fn stop_loss_caps_losses_after_events() {
        let crash = position_pnl(
            DIRECTION_LONG,
            1_000_000,
            900_000,
            &COMMON,
            MarketEvent::Calm,
        );
        assert_eq!(crash, Some(-COMMON.stop_loss_cents));
        let storm = position_pnl(
            DIRECTION_SHORT,
            1_000_000,
            1_000_700,
            &COMMON,
            MarketEvent::VolatilityStorm,
        );
        assert_eq!(storm, Some(-28_000));
    }

    #[test]
    fn absurd_prices_cap_at_take_profit_without_overflow() {
        let moon = position_pnl(
            DIRECTION_LONG,
            1,
            i64::MAX,
            &RARITIES[3],
            MarketEvent::VolatilityStorm,
        );
        assert_eq!(moon, Some(TAKE_PROFIT_CENTS));
        let squeezed = position_pnl(DIRECTION_SHORT, 1, i64::MAX, &COMMON, MarketEvent::Calm);
        assert_eq!(squeezed, Some(-COMMON.stop_loss_cents));
    }

    #[test]
    fn events_scale_only_their_side() {
        let up = |direction, event| position_pnl(direction, 1_000_000, 1_000_100, &COMMON, event);
        assert_eq!(up(DIRECTION_LONG, MarketEvent::BullRun), Some(4_000));
        assert_eq!(up(DIRECTION_SHORT, MarketEvent::BullRun), Some(-2_000));
        assert_eq!(up(DIRECTION_LONG, MarketEvent::BearRaid), Some(2_000));
        assert_eq!(up(DIRECTION_SHORT, MarketEvent::SafeHaven), Some(-1_000));
        assert_eq!(up(DIRECTION_LONG, MarketEvent::SafeHaven), Some(2_000));
    }

    #[test]
    fn unavailable_prices_score_flat_and_bad_direction_fails() {
        assert_eq!(
            position_pnl(DIRECTION_LONG, 0, 5, &COMMON, MarketEvent::Calm),
            Some(0)
        );
        assert_eq!(position_pnl(7, 1, 2, &COMMON, MarketEvent::Calm), None);
    }

    #[test]
    fn forfeit_is_worse_than_any_stop() {
        for stats in RARITIES {
            assert!(crate::constants::FORFEIT_PNL_CENTS < -stats.stop_loss_cents);
        }
    }

    #[test]
    fn winner_uses_totals_then_rounds() {
        assert_eq!(match_winner([10, 5], [0, 3]), Some(0));
        assert_eq!(match_winner([5, 5], [1, 2]), Some(1));
        assert_eq!(match_winner([5, 5], [1, 1]), None);
    }

    #[test]
    fn rating_delta_is_bounded() {
        assert_eq!(rating_delta(1000, 1000), 16);
        assert_eq!(rating_delta(1000, 2000), 32);
        assert_eq!(rating_delta(2000, 1000), 4);
    }

    #[test]
    fn event_rolls_cover_all_events_with_exact_odds() {
        let mut counts = [0u32; 5];
        for roll in 0..100u8 {
            let event = MarketEvent::from_roll(roll);
            counts[event as usize] += 1;
            assert_eq!(MarketEvent::from_u8(event as u8), event);
        }
        assert_eq!(counts, [30, 18, 18, 18, 16]);
    }

    #[test]
    fn roll_event_is_deterministic_and_avoids_modulo_bias() {
        let seed = [7u8; 32];
        for round in 0..3u8 {
            assert_eq!(roll_event(&seed, round), roll_event(&seed, round));
        }
        let mut counts = [0u32; 5];
        const SEEDS: u32 = 10_000;
        for i in 0..SEEDS {
            let mut seed = [0u8; 32];
            seed[..4].copy_from_slice(&i.to_le_bytes());
            counts[roll_event(&seed, 0) as usize] += 1;
        }
        // 10,000 draws: 3000/1800/1800/1800/1600. Generous fixed tolerance because the
        // hash inputs are fixed, so this test is deterministic.
        let expected = [3_000i64, 1_800, 1_800, 1_800, 1_600];
        for (count, expected) in counts.iter().zip(expected) {
            assert!(
                (i64::from(*count) - expected).abs() < 250,
                "event odds drifted: {counts:?}"
            );
        }
    }
}
