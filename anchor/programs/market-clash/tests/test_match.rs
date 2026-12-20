//! In-match play (VRF seed, commit-reveal rounds, crank), then base-layer settlement and
//! rewards. Delegation and the VRF request CPI need live MagicBlock programs, so the state
//! they produce is written directly and the devnet e2e script covers the real path.

mod common;

use anchor_lang::{
    error::ErrorCode,
    prelude::{AccountMeta, Pubkey},
    solana_program::instruction::Instruction,
};
use anchor_spl::token_interface::TokenAccount;
use common::*;
use ephemeral_rollups_sdk::consts::{MAGIC_CONTEXT_ID, MAGIC_PROGRAM_ID};
use ephemeral_rollups_sdk::vrf::consts::{
    program_identity_pubkey, DEFAULT_EPHEMERAL_QUEUE, DEFAULT_QUEUE, VRF_PROGRAM_ID,
};
use market_clash::{
    constants::*,
    errors::ClashError,
    game::scoring::{DIRECTION_LONG, DIRECTION_SHORT},
    state::{
        Card, Match, MatchStatus, Phase, Profile, DRAW, MOVE_FORFEITED, MOVE_REVEALED,
        ORIGIN_REWARD,
    },
};
use solana_account::Account;

fn active_match(stake: u64) -> (litesvm::LiteSVM, Player, Player, Pubkey) {
    let mut svm = svm();
    init_config(&mut svm);
    let (one, two, key) = ready_match(&mut svm, stake);
    start_match(&mut svm, &key);
    svm.airdrop(&one.session, SOL).unwrap();
    (svm, one, two, key)
}

/// Seat 0 (session key) goes long, seat 1 (wallet) goes short, on a market that rallies
/// every round: seat 0 wins every round.
fn play_full_match(svm: &mut litesvm::LiteSVM, one: &Player, two: &Player, key: &Pubkey) {
    for round in 0..ROUNDS as u8 {
        play_round(
            svm,
            key,
            [one.session, two.wallet],
            round,
            [(round, DIRECTION_LONG), (round, DIRECTION_SHORT)],
        );
    }
}

fn request_seed_ix(payer: Pubkey, match_account: Pubkey, queue: Pubkey) -> Instruction {
    ix(
        market_clash::instruction::RequestSeed {},
        market_clash::accounts::RequestSeed {
            payer,
            match_account,
            oracle_queue: queue,
            program_identity: program_identity_pubkey(&market_clash::ID),
            vrf_program: VRF_PROGRAM_ID,
            slot_hashes: anchor_lang::prelude::pubkey!(
                "SysvarS1otHashes111111111111111111111111111"
            ),
            system_program: anchor_lang::system_program::ID,
        },
    )
}

#[test]
fn seed_callback_only_accepts_the_vrf_identity_and_latest_request() {
    let mut svm = svm();
    init_config(&mut svm);
    let (one, _, key) = ready_match(&mut svm, 0);
    let mut game: Match = read(&svm, &key);
    game.status = MatchStatus::AwaitingSeed;
    game.vrf_nonce = 2;
    write_match(&mut svm, &key, &game);

    // A player forging randomness.
    expect_code(
        send(
            &mut svm,
            &[seed_callback_ix(one.wallet, key, [1; 32], 2)],
            &one.wallet,
        ),
        anchor(ErrorCode::ConstraintAddress),
    );
    // The right identity listed without its signature.
    let mut unsigned = seed_callback_ix(vrf_identity(), key, [1; 32], 2);
    unsigned.accounts[0].is_signer = false;
    expect_code(
        send(&mut svm, &[unsigned], &one.wallet),
        anchor(ErrorCode::AccountNotSigner),
    );

    let identity = vrf_identity();
    svm.airdrop(&identity, SOL).unwrap();
    // A superseded request.
    expect_code(
        send(
            &mut svm,
            &[seed_callback_ix(identity, key, [1; 32], 1)],
            &identity,
        ),
        clash(ClashError::StaleRandomness),
    );
    send(
        &mut svm,
        &[seed_callback_ix(identity, key, [9; 32], 2)],
        &identity,
    )
    .unwrap();
    let game: Match = read(&svm, &key);
    assert_eq!(game.status, MatchStatus::Active);
    assert_eq!(game.seed, [9; 32]);
    assert_eq!((game.round, game.phase), (0, Phase::Commit));
    assert_eq!(game.phase_deadline, NOW + COMMIT_SECS);
    // Replay of the same fulfillment.
    expect_code(
        send(
            &mut svm,
            &[seed_callback_ix(identity, key, [8; 32], 2)],
            &identity,
        ),
        clash(ClashError::StaleRandomness),
    );
}

#[test]
fn seed_requests_are_validated_before_the_vrf_cpi() {
    let mut svm = svm();
    init_config(&mut svm);
    // Stand-in executable at the VRF address; every case below fails before any CPI.
    svm.add_program(VRF_PROGRAM_ID, PROGRAM_SO).unwrap();
    let (one, _, key) = ready_match(&mut svm, 0);

    expect_code(
        send(
            &mut svm,
            &[request_seed_ix(one.wallet, key, DEFAULT_QUEUE)],
            &one.wallet,
        ),
        clash(ClashError::InvalidOracleQueue),
    );
    let outsider = funded(&mut svm);
    expect_code(
        send(
            &mut svm,
            &[request_seed_ix(outsider, key, DEFAULT_EPHEMERAL_QUEUE)],
            &outsider,
        ),
        clash(ClashError::NotAPlayer),
    );

    let mut game: Match = read(&svm, &key);
    game.status = MatchStatus::AwaitingSeed;
    game.vrf_requested_at = NOW;
    write_match(&mut svm, &key, &game);
    expect_code(
        send(
            &mut svm,
            &[request_seed_ix(one.wallet, key, DEFAULT_EPHEMERAL_QUEUE)],
            &one.wallet,
        ),
        clash(ClashError::SeedPending),
    );

    game.status = MatchStatus::Active;
    write_match(&mut svm, &key, &game);
    expect_code(
        send(
            &mut svm,
            &[request_seed_ix(one.wallet, key, DEFAULT_EPHEMERAL_QUEUE)],
            &one.wallet,
        ),
        clash(ClashError::InvalidMatchState),
    );
}

#[test]
fn full_match_pays_the_pot_rates_players_and_mints_one_reward() {
    let (mut svm, one, two, key) = active_match(STAKE);
    play_full_match(&mut svm, &one, &two, &key);

    let game: Match = read(&svm, &key);
    assert_eq!(game.status, MatchStatus::Finished);
    assert_eq!(game.phase, Phase::Done);
    assert_eq!(game.winner, 0);
    assert_eq!(game.round_wins, [3, 0]);
    assert!(
        game.totals[0] > 0 && game.totals[1] < 0,
        "{:?}",
        game.totals
    );
    for round in 0..ROUNDS {
        assert_eq!(game.moves[0][round].state, MOVE_REVEALED);
        assert_eq!(game.start_prices[round], flat_prices());
        assert_eq!(game.end_prices[round], rallied_prices());
    }
    assert_eq!(game.cards_used, [0b111, 0b111]);

    // Anyone may settle; the pot goes to the winner's wallet, never to a session key.
    let keeper = funded(&mut svm);
    let before = balance(&svm, &one.wallet);
    send(&mut svm, &[settle_ix(keeper, &game, key)], &keeper).unwrap();
    assert_eq!(balance(&svm, &one.wallet), before + 2 * STAKE);
    assert_eq!(balance(&svm, &vault_pda(&key)), 0);

    let winner: Profile = read(&svm, &profile_pda(&one.wallet));
    let loser: Profile = read(&svm, &profile_pda(&two.wallet));
    assert_eq!(
        (winner.wins, winner.losses, winner.matches_played),
        (1, 0, 1)
    );
    assert_eq!((loser.wins, loser.losses, loser.matches_played), (0, 1, 1));
    assert_eq!(winner.rating, STARTING_RATING + 16);
    assert_eq!(loser.rating, STARTING_RATING - 16);
    assert_eq!(winner.total_pnl_cents, game.totals[0]);

    // Replay.
    expect_code(
        send(&mut svm, &[settle_ix(keeper, &game, key)], &keeper),
        clash(ClashError::AlreadySettled),
    );

    // The loser and the winner's session key cannot claim the reward.
    expect_code(
        send(
            &mut svm,
            &[claim_reward_ix(two.wallet, key, Pubkey::new_unique())],
            &two.wallet,
        ),
        clash(ClashError::NotWinner),
    );
    expect_code(
        send(
            &mut svm,
            &[claim_reward_ix(one.session, key, Pubkey::new_unique())],
            &one.session,
        ),
        anchor(ErrorCode::AccountNotInitialized),
    );

    let mint = Pubkey::new_unique();
    send(
        &mut svm,
        &[claim_reward_ix(one.wallet, key, mint)],
        &one.wallet,
    )
    .unwrap();
    let card: Card = read(&svm, &card_pda(&mint));
    assert_eq!(card.origin, ORIGIN_REWARD);
    assert_eq!(card.minted_by, one.wallet);
    let token: TokenAccount = read(&svm, &ata(&one.wallet, &mint));
    assert_eq!((token.owner, token.amount), (one.wallet, 1));

    // Replay with a fresh mint.
    expect_code(
        send(
            &mut svm,
            &[claim_reward_ix(one.wallet, key, Pubkey::new_unique())],
            &one.wallet,
        ),
        clash(ClashError::RewardAlreadyClaimed),
    );
}

#[test]
fn a_free_match_settles_without_a_vault() {
    let (mut svm, one, two, key) = active_match(0);
    play_full_match(&mut svm, &one, &two, &key);
    let game: Match = read(&svm, &key);
    assert_eq!(game.status, MatchStatus::Finished);
    assert_eq!(balance(&svm, &vault_pda(&key)), 0);

    let keeper = funded(&mut svm);
    let before = [balance(&svm, &one.wallet), balance(&svm, &two.wallet)];
    send(&mut svm, &[settle_ix(keeper, &game, key)], &keeper).unwrap();
    assert_eq!(balance(&svm, &one.wallet), before[0]);
    assert_eq!(balance(&svm, &two.wallet), before[1]);
    let winner: Profile = read(&svm, &profile_pda(&one.wallet));
    assert_eq!((winner.wins, winner.rating), (1, STARTING_RATING + 16));
}

#[test]
fn settlement_waits_for_a_final_result() {
    let (mut svm, one, two, key) = active_match(STAKE);
    let game: Match = read(&svm, &key);
    let keeper = funded(&mut svm);
    expect_code(
        send(&mut svm, &[settle_ix(keeper, &game, key)], &keeper),
        clash(ClashError::InvalidMatchState),
    );
    expect_code(
        send(
            &mut svm,
            &[claim_reward_ix(one.wallet, key, Pubkey::new_unique())],
            &one.wallet,
        ),
        clash(ClashError::InvalidMatchState),
    );

    // Wrong payout accounts are rejected even once the match is final.
    play_full_match(&mut svm, &one, &two, &key);
    let game: Match = read(&svm, &key);
    let mut swapped = settle_ix(keeper, &game, key);
    swapped.accounts.swap(3, 4);
    expect_code(
        send(&mut svm, &[swapped], &keeper),
        clash(ClashError::AccountMismatch),
    );
}

#[test]
fn commits_check_seat_round_phase_and_deadline() {
    let (mut svm, one, two, key) = active_match(0);
    set_feeds(&mut svm, flat_prices());
    let hash = commitment(&key, 0, 0, 0, DIRECTION_LONG);

    let outsider = funded(&mut svm);
    expect_code(
        send(&mut svm, &[commit_ix(outsider, key, 0, hash)], &outsider),
        clash(ClashError::NotAPlayer),
    );
    expect_code(
        send(
            &mut svm,
            &[commit_ix(one.session, key, 1, hash)],
            &one.session,
        ),
        clash(ClashError::WrongRound),
    );
    send(
        &mut svm,
        &[commit_ix(one.session, key, 0, hash)],
        &one.session,
    )
    .unwrap();
    // The seat's wallet and session key share one commitment.
    expect_code(
        send(
            &mut svm,
            &[commit_ix(one.wallet, key, 0, hash)],
            &one.wallet,
        ),
        clash(ClashError::AlreadyCommitted),
    );

    // A substituted feed cannot price the window.
    let mut forged = commit_ix(
        two.wallet,
        key,
        0,
        commitment(&key, 0, 1, 0, DIRECTION_LONG),
    );
    forged.accounts[2] = AccountMeta::new_readonly(Pubkey::new_unique(), false);
    expect_code(
        send(&mut svm, &[forged], &two.wallet),
        clash(ClashError::InvalidPriceFeeds),
    );

    set_clock(&mut svm, NOW + COMMIT_SECS + 1);
    expect_code(
        send(
            &mut svm,
            &[commit_ix(
                two.wallet,
                key,
                0,
                commitment(&key, 0, 1, 0, DIRECTION_LONG),
            )],
            &two.wallet,
        ),
        clash(ClashError::DeadlinePassed),
    );
}

#[test]
fn reveals_must_match_the_commitment_once() {
    let (mut svm, one, two, key) = active_match(0);
    set_feeds(&mut svm, flat_prices());
    for (seat, actor) in [(0, one.session), (1, two.wallet)] {
        let hash = commitment(&key, 0, seat, 0, DIRECTION_LONG);
        send(&mut svm, &[commit_ix(actor, key, 0, hash)], &actor).unwrap();
    }
    let game: Match = read(&svm, &key);
    assert_eq!(game.phase, Phase::Window);
    assert_eq!(game.start_prices[0], flat_prices());

    // Too early: the window is still open.
    expect_code(
        send(
            &mut svm,
            &[reveal_ix(
                one.session,
                key,
                0,
                0,
                DIRECTION_LONG,
                salt(0, 0),
            )],
            &one.session,
        ),
        clash(ClashError::WrongPhase),
    );

    set_clock(&mut svm, game.window_end);
    set_feeds(&mut svm, rallied_prices());
    // Changing the direction after seeing the move.
    expect_code(
        send(
            &mut svm,
            &[reveal_ix(
                one.session,
                key,
                0,
                0,
                DIRECTION_SHORT,
                salt(0, 0),
            )],
            &one.session,
        ),
        clash(ClashError::CommitmentMismatch),
    );
    // Claiming the opponent's commitment.
    expect_code(
        send(
            &mut svm,
            &[reveal_ix(
                one.session,
                key,
                0,
                0,
                DIRECTION_LONG,
                salt(1, 0),
            )],
            &one.session,
        ),
        clash(ClashError::CommitmentMismatch),
    );
    send(
        &mut svm,
        &[reveal_ix(
            one.session,
            key,
            0,
            0,
            DIRECTION_LONG,
            salt(0, 0),
        )],
        &one.session,
    )
    .unwrap();
    let game: Match = read(&svm, &key);
    assert_eq!(game.phase, Phase::Reveal);
    assert_eq!(game.end_prices[0], rallied_prices());
    expect_code(
        send(
            &mut svm,
            &[reveal_ix(one.wallet, key, 0, 0, DIRECTION_LONG, salt(0, 0))],
            &one.wallet,
        ),
        clash(ClashError::AlreadyResolved),
    );
    send(
        &mut svm,
        &[reveal_ix(two.wallet, key, 0, 0, DIRECTION_LONG, salt(1, 0))],
        &two.wallet,
    )
    .unwrap();
    let game: Match = read(&svm, &key);
    assert_eq!((game.round, game.phase), (1, Phase::Commit));
    assert_eq!(game.round_pnl[0][0], game.round_pnl[1][0]);

    // Round two: replaying an already-played card is refused at reveal.
    set_feeds(&mut svm, flat_prices());
    for (seat, actor) in [(0, one.session), (1, two.wallet)] {
        let hash = commitment(&key, 1, seat, 0, DIRECTION_LONG);
        send(&mut svm, &[commit_ix(actor, key, 1, hash)], &actor).unwrap();
    }
    let game: Match = read(&svm, &key);
    set_clock(&mut svm, game.window_end);
    expect_code(
        send(
            &mut svm,
            &[reveal_ix(
                one.session,
                key,
                1,
                0,
                DIRECTION_LONG,
                salt(0, 1),
            )],
            &one.session,
        ),
        clash(ClashError::InvalidCard),
    );
}

#[test]
fn the_crank_forfeits_absent_players_and_finishes_the_match() {
    let (mut svm, one, _, key) = active_match(STAKE);
    let keeper = funded(&mut svm);
    expect_code(
        send(&mut svm, &[advance_ix(keeper, key, true)], &keeper),
        clash(ClashError::NothingToAdvance),
    );

    for round in 0..ROUNDS as u8 {
        // Only seat 0 commits; seat 1 has walked away.
        set_feeds(&mut svm, flat_prices());
        let hash = commitment(&key, round, 0, round, DIRECTION_LONG);
        send(
            &mut svm,
            &[commit_ix(one.session, key, round, hash)],
            &one.session,
        )
        .unwrap();
        let game: Match = read(&svm, &key);
        set_clock(&mut svm, game.phase_deadline + 1);
        set_feeds(&mut svm, flat_prices());
        if round == 0 {
            // Opening the window needs prices.
            expect_code(
                send(&mut svm, &[advance_ix(keeper, key, false)], &keeper),
                clash(ClashError::InvalidPriceFeeds),
            );
        }
        send(&mut svm, &[advance_ix(keeper, key, true)], &keeper).unwrap();
        let game: Match = read(&svm, &key);
        assert_eq!(game.phase, Phase::Window);
        assert_eq!(game.moves[1][round as usize].state, MOVE_FORFEITED);

        set_clock(&mut svm, game.window_end);
        set_feeds(&mut svm, rallied_prices());
        send(
            &mut svm,
            &[reveal_ix(
                one.session,
                key,
                round,
                round,
                DIRECTION_LONG,
                salt(0, round),
            )],
            &one.session,
        )
        .unwrap();
    }

    let game: Match = read(&svm, &key);
    assert_eq!(game.status, MatchStatus::Finished);
    assert_eq!(game.winner, 0);
    assert_eq!(game.round_pnl[1], [FORFEIT_PNL_CENTS; ROUNDS]);

    // A walkover pays the pot but earns no reward card.
    send(&mut svm, &[settle_ix(keeper, &game, key)], &keeper).unwrap();
    expect_code(
        send(
            &mut svm,
            &[claim_reward_ix(one.wallet, key, Pubkey::new_unique())],
            &one.wallet,
        ),
        clash(ClashError::RewardNotEligible),
    );
    // Nothing left to crank.
    expect_code(
        send(&mut svm, &[advance_ix(keeper, key, true)], &keeper),
        clash(ClashError::NothingToAdvance),
    );
}

#[test]
fn nobody_playing_is_a_draw_that_refunds_both_stakes() {
    let (mut svm, one, two, key) = active_match(STAKE);
    let keeper = funded(&mut svm);
    for _ in 0..ROUNDS {
        let game: Match = read(&svm, &key);
        set_clock(&mut svm, game.phase_deadline + 1);
        send(&mut svm, &[advance_ix(keeper, key, true)], &keeper).unwrap();
    }
    let game: Match = read(&svm, &key);
    assert_eq!(game.status, MatchStatus::Finished);
    assert_eq!(game.winner, DRAW);

    let before = [balance(&svm, &one.wallet), balance(&svm, &two.wallet)];
    send(&mut svm, &[settle_ix(keeper, &game, key)], &keeper).unwrap();
    assert_eq!(balance(&svm, &one.wallet), before[0] + STAKE);
    assert_eq!(balance(&svm, &two.wallet), before[1] + STAKE);
    let profile: Profile = read(&svm, &profile_pda(&one.wallet));
    assert_eq!((profile.draws, profile.rating), (1, STARTING_RATING));
    expect_code(
        send(
            &mut svm,
            &[claim_reward_ix(one.wallet, key, Pubkey::new_unique())],
            &one.wallet,
        ),
        clash(ClashError::NotWinner),
    );
}

#[test]
fn a_match_without_randomness_is_voided_and_refunded_unrated() {
    let mut svm = svm();
    init_config(&mut svm);
    let (one, two, key) = ready_match(&mut svm, STAKE);
    let keeper = funded(&mut svm);
    expect_code(
        send(&mut svm, &[advance_ix(keeper, key, false)], &keeper),
        clash(ClashError::NothingToAdvance),
    );
    set_clock(&mut svm, NOW + SEED_VOID_SECS + 1);
    send(&mut svm, &[advance_ix(keeper, key, false)], &keeper).unwrap();
    let game: Match = read(&svm, &key);
    assert_eq!(game.status, MatchStatus::Voided);

    // A late VRF fulfillment cannot revive it.
    let identity = vrf_identity();
    svm.airdrop(&identity, SOL).unwrap();
    expect_code(
        send(
            &mut svm,
            &[seed_callback_ix(identity, key, [3; 32], 0)],
            &identity,
        ),
        clash(ClashError::StaleRandomness),
    );

    let before = [balance(&svm, &one.wallet), balance(&svm, &two.wallet)];
    send(&mut svm, &[settle_ix(keeper, &game, key)], &keeper).unwrap();
    assert_eq!(balance(&svm, &one.wallet), before[0] + STAKE);
    assert_eq!(balance(&svm, &two.wallet), before[1] + STAKE);
    let profile: Profile = read(&svm, &profile_pda(&two.wallet));
    assert_eq!(
        (profile.matches_played, profile.rating),
        (0, STARTING_RATING)
    );
}

/// Both seats commit to `(card, direction)` for `round` at the current clock with flat
/// prices; returns the match after the second commit opened the window.
fn commit_both(
    svm: &mut litesvm::LiteSVM,
    one: &Player,
    two: &Player,
    key: &Pubkey,
    round: u8,
) -> Match {
    set_feeds(svm, flat_prices());
    for (seat, actor) in [(0, one.session), (1, two.wallet)] {
        let direction = if seat == 0 {
            DIRECTION_LONG
        } else {
            DIRECTION_SHORT
        };
        let hash = commitment(key, round, seat, round, direction);
        send(svm, &[commit_ix(actor, *key, round, hash)], &actor).unwrap();
    }
    read(svm, key)
}

fn reveal_both(svm: &mut litesvm::LiteSVM, one: &Player, two: &Player, key: &Pubkey, round: u8) {
    for (seat, actor) in [(0, one.session), (1, two.wallet)] {
        let direction = if seat == 0 {
            DIRECTION_LONG
        } else {
            DIRECTION_SHORT
        };
        send(
            svm,
            &[reveal_ix(
                actor,
                *key,
                round,
                round,
                direction,
                salt(seat, round),
            )],
            &actor,
        )
        .unwrap();
    }
}

#[test]
fn a_late_close_scores_the_round_flat() {
    let (mut svm, one, two, key) = active_match(0);
    let game = commit_both(&mut svm, &one, &two, &key, 0);
    // The losing side stalls past the grace period; the rally no longer counts.
    set_clock(&mut svm, game.window_end + END_GRACE_SECS + 1);
    set_feeds(&mut svm, rallied_prices());
    reveal_both(&mut svm, &one, &two, &key, 0);
    let game: Match = read(&svm, &key);
    assert_eq!(game.end_prices[0], game.start_prices[0]);
    assert_eq!([game.round_pnl[0][0], game.round_pnl[1][0]], [0, 0]);
}

#[test]
fn a_close_within_the_grace_period_uses_live_prices() {
    let (mut svm, one, two, key) = active_match(0);
    let game = commit_both(&mut svm, &one, &two, &key, 0);
    set_clock(&mut svm, game.window_end + END_GRACE_SECS);
    set_feeds(&mut svm, rallied_prices());
    reveal_both(&mut svm, &one, &two, &key, 0);
    let game: Match = read(&svm, &key);
    assert_eq!(game.end_prices[0], rallied_prices());
    assert!(game.round_pnl[0][0] > 0 && game.round_pnl[1][0] < 0);
}

#[test]
fn stale_feeds_score_flat() {
    let (mut svm, one, two, key) = active_match(0);
    let game = commit_both(&mut svm, &one, &two, &key, 0);
    set_clock(&mut svm, game.window_end);
    set_feeds_at(
        &mut svm,
        rallied_prices(),
        game.window_end - MAX_PRICE_AGE_SECS - 1,
        market_clash::game::assets::ORACLE_PROGRAM_ID,
    );
    reveal_both(&mut svm, &one, &two, &key, 0);
    let game: Match = read(&svm, &key);
    assert_eq!(game.end_prices[0], [0; 6]);
    assert_eq!([game.round_pnl[0][0], game.round_pnl[1][0]], [0, 0]);
}

#[test]
fn feeds_owned_by_another_program_are_rejected() {
    let (mut svm, one, two, key) = active_match(0);
    set_feeds_at(&mut svm, flat_prices(), NOW, Pubkey::new_unique());
    send(
        &mut svm,
        &[commit_ix(
            one.session,
            key,
            0,
            commitment(&key, 0, 0, 0, DIRECTION_LONG),
        )],
        &one.session,
    )
    .unwrap();
    expect_code(
        send(
            &mut svm,
            &[commit_ix(
                two.wallet,
                key,
                0,
                commitment(&key, 0, 1, 0, DIRECTION_LONG),
            )],
            &two.wallet,
        ),
        clash(ClashError::InvalidPriceFeeds),
    );
}

#[test]
fn a_match_that_cannot_advance_is_voided_after_the_stall_period() {
    let (mut svm, one, two, key) = active_match(STAKE);
    // Feeds become unreadable (moved oracle) after one seat commits.
    set_feeds(&mut svm, flat_prices());
    send(
        &mut svm,
        &[commit_ix(
            one.session,
            key,
            0,
            commitment(&key, 0, 0, 0, DIRECTION_LONG),
        )],
        &one.session,
    )
    .unwrap();
    set_feeds_at(&mut svm, flat_prices(), NOW, Pubkey::new_unique());
    let keeper = funded(&mut svm);
    set_clock(&mut svm, NOW + COMMIT_SECS + 1);
    expect_code(
        send(&mut svm, &[advance_ix(keeper, key, true)], &keeper),
        clash(ClashError::InvalidPriceFeeds),
    );
    set_clock(&mut svm, NOW + COMMIT_SECS + STALL_VOID_SECS + 1);
    send(&mut svm, &[advance_ix(keeper, key, true)], &keeper).unwrap();
    let game: Match = read(&svm, &key);
    assert_eq!(game.status, MatchStatus::Voided);

    let before = [balance(&svm, &one.wallet), balance(&svm, &two.wallet)];
    send(&mut svm, &[settle_ix(keeper, &game, key)], &keeper).unwrap();
    assert_eq!(balance(&svm, &one.wallet), before[0] + STAKE);
    assert_eq!(balance(&svm, &two.wallet), before[1] + STAKE);
}

#[test]
fn reveals_for_another_round_are_rejected() {
    let (mut svm, one, two, key) = active_match(0);
    let game = commit_both(&mut svm, &one, &two, &key, 0);
    set_clock(&mut svm, game.window_end);
    set_feeds(&mut svm, rallied_prices());
    expect_code(
        send(
            &mut svm,
            &[reveal_ix(
                one.session,
                key,
                1,
                0,
                DIRECTION_LONG,
                salt(0, 0),
            )],
            &one.session,
        ),
        clash(ClashError::WrongRound),
    );
}

#[test]
fn a_reassigned_loser_wallet_cannot_block_settlement() {
    let (mut svm, one, two, key) = active_match(STAKE);
    play_full_match(&mut svm, &one, &two, &key);
    // The loser hands their wallet to another program (SystemProgram::Assign).
    let mut wallet = svm.get_account(&two.wallet).unwrap();
    wallet.owner = Pubkey::new_unique();
    svm.set_account(two.wallet, wallet).unwrap();

    let game: Match = read(&svm, &key);
    let keeper = funded(&mut svm);
    let before = balance(&svm, &one.wallet);
    send(&mut svm, &[settle_ix(keeper, &game, key)], &keeper).unwrap();
    assert_eq!(balance(&svm, &one.wallet), before + 2 * STAKE);
    let mint = Pubkey::new_unique();
    send(
        &mut svm,
        &[claim_reward_ix(one.wallet, key, mint)],
        &one.wallet,
    )
    .unwrap();
}

#[test]
fn a_delegated_match_cannot_be_settled_on_the_base_layer() {
    let (mut svm, one, two, key) = active_match(STAKE);
    play_full_match(&mut svm, &one, &two, &key);
    let game: Match = read(&svm, &key);
    // While delegated, the base-layer copy is owned by the Delegation Program.
    let mut account = svm.get_account(&key).unwrap();
    account.owner = ephemeral_rollups_sdk::id();
    svm.set_account(key, account).unwrap();
    let keeper = funded(&mut svm);
    expect_code(
        send(&mut svm, &[settle_ix(keeper, &game, key)], &keeper),
        anchor(ErrorCode::AccountOwnedByWrongProgram),
    );
}

#[test]
fn finishing_requires_a_final_result() {
    let (mut svm, one, _, key) = active_match(0);
    // Stand-in executable at the Magic program address; the check fails before any CPI.
    svm.add_program(MAGIC_PROGRAM_ID, PROGRAM_SO).unwrap();
    svm.set_account(
        MAGIC_CONTEXT_ID,
        Account {
            lamports: SOL,
            data: vec![0; 8],
            owner: MAGIC_PROGRAM_ID,
            executable: false,
            rent_epoch: 0,
        },
    )
    .unwrap();
    let finish = ix(
        market_clash::instruction::FinishMatch {},
        market_clash::accounts::FinishMatch {
            payer: one.wallet,
            match_account: key,
            magic_program: MAGIC_PROGRAM_ID,
            magic_context: MAGIC_CONTEXT_ID,
        },
    );
    expect_code(
        send(&mut svm, &[finish], &one.wallet),
        clash(ClashError::InvalidMatchState),
    );
}

#[test]
fn only_the_seat_wallet_rotates_its_session_key() {
    let (mut svm, one, two, key) = active_match(0);
    let fresh = Pubkey::new_unique();
    svm.airdrop(&fresh, SOL).unwrap();

    // The session key itself, the opponent and outsiders cannot rotate seat 0.
    expect_code(
        send(
            &mut svm,
            &[rotate_ix(one.session, key, fresh)],
            &one.session,
        ),
        clash(ClashError::NotAPlayer),
    );
    let outsider = funded(&mut svm);
    expect_code(
        send(&mut svm, &[rotate_ix(outsider, key, fresh)], &outsider),
        clash(ClashError::NotAPlayer),
    );
    for taken in [two.wallet, two.session, one.wallet, Pubkey::default()] {
        expect_code(
            send(&mut svm, &[rotate_ix(one.wallet, key, taken)], &one.wallet),
            clash(ClashError::InvalidSessionKey),
        );
    }

    send(&mut svm, &[rotate_ix(one.wallet, key, fresh)], &one.wallet).unwrap();
    let game: Match = read(&svm, &key);
    assert_eq!(game.session_keys, [fresh, two.session]);
    set_feeds(&mut svm, flat_prices());
    expect_code(
        send(
            &mut svm,
            &[commit_ix(
                one.session,
                key,
                0,
                commitment(&key, 0, 0, 0, DIRECTION_LONG),
            )],
            &one.session,
        ),
        clash(ClashError::NotAPlayer),
    );
    send(
        &mut svm,
        &[commit_ix(
            fresh,
            key,
            0,
            commitment(&key, 0, 0, 0, DIRECTION_LONG),
        )],
        &fresh,
    )
    .unwrap();
}
