//! Seeds, limits and timing. Every tunable that affects fairness lives here so tests and
//! clients can reference one source of truth.

use anchor_lang::prelude::*;

/// The deployer wallet that may initialize and update [`crate::state::Config`].
/// Changing it requires a redeploy; see docs/onchain.md.
pub const ADMIN: Pubkey = pubkey!("8ttfqCTZUd2cynZsUhrrGxJU873zeJCgiGTZWJCxk83d");

pub const CONFIG_SEED: &[u8] = b"config";
pub const PROFILE_SEED: &[u8] = b"profile";
pub const CARD_SEED: &[u8] = b"card";
pub const MINT_AUTHORITY_SEED: &[u8] = b"mint_authority";
pub const MATCH_SEED: &[u8] = b"match";
pub const VAULT_SEED: &[u8] = b"vault";

/// Cards per loadout and rounds per match: every card is played exactly once.
pub const LOADOUT_SIZE: usize = 3;
pub const ROUNDS: usize = 3;
pub const SEATS: usize = 2;

/// Seconds each player has to commit a move once a round opens.
pub const COMMIT_SECS: i64 = 30;
/// Seconds each player has to reveal once the price window closes.
pub const REVEAL_SECS: i64 = 20;
/// Seconds after a VRF request before a new request may replace it.
pub const SEED_RETRY_SECS: i64 = 15;
/// Seconds after the join (which delegates the match) without randomness before anyone may
/// void the match.
pub const SEED_VOID_SECS: i64 = 120;
/// Seconds after the window closes within which the closing prices are still read. Later
/// snapshots score the round flat, so stalling never improves a losing position.
pub const END_GRACE_SECS: i64 = 10;
/// Seconds past a phase deadline after which a match whose state can no longer advance
/// (a feed account missing or substituted) may be voided by anyone. Stale or invalid
/// prices never stall a match: they score flat.
pub const STALL_VOID_SECS: i64 = 300;

/// Price window bounds, in seconds.
pub const MIN_WINDOW_SECS: u16 = 10;
pub const MAX_WINDOW_SECS: u16 = 60;

/// Optional stake bounds. A non-zero stake must keep the vault rent-exempt.
pub const MIN_STAKE_LAMPORTS: u64 = 10_000_000;
pub const MAX_STAKE_LAMPORTS: u64 = 1_000_000_000;

/// Oldest acceptable upstream price, measured against the ER clock. ER feeds update
/// several times a second, so anything older is treated as unavailable.
pub const MAX_PRICE_AGE_SECS: i64 = 10;
/// Tolerated clock skew for prices published "in the future".
pub const MAX_PRICE_SKEW_SECS: i64 = 10;

/// PnL, in cents, booked for a seat that fails to commit or reveal. Worse than any stop-loss.
pub const FORFEIT_PNL_CENTS: i64 = -50_000;

pub const STARTING_RATING: u32 = 1_000;
pub const MIN_RATING: u32 = 100;

pub const MAX_BASE_URI_LEN: usize = 96;
pub const MAX_VALIDATORS: usize = 4;

pub const CARD_SYMBOL: &str = "MCLASH";

/// Number of starter cards a new profile can claim.
pub const STARTER_CARDS: u8 = 3;
