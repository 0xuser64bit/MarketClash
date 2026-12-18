//! In-match instructions. They run on the Ephemeral Rollup while the match is delegated,
//! signed by a player's wallet or the per-match session key registered at create/join.

use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::{vrf, vrf_callback};
use ephemeral_rollups_sdk::vrf::consts::{
    program_identity_pubkey, DEFAULT_EPHEMERAL_QUEUE, DEFAULT_EPHEMERAL_TEST_QUEUE,
};
use ephemeral_rollups_sdk::vrf::instructions::{
    create_request_randomness_ix_const, RequestRandomnessParams,
};
use ephemeral_rollups_sdk::vrf::types::SerializableAccountMeta;

use crate::constants::*;
use crate::errors::ClashError;
use crate::game::oracle::read_prices;
use crate::state::{Match, MatchStatus, Phase};

/// Requester identity PDA, derived at compile time.
const PROGRAM_IDENTITY: Pubkey = program_identity_pubkey(&crate::ID);

#[vrf]
#[derive(Accounts)]
pub struct RequestSeed<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub match_account: Account<'info, Match>,
    /// CHECK: must be the delegated (ephemeral) VRF queue.
    #[account(
        mut,
        constraint = oracle_queue.key() == DEFAULT_EPHEMERAL_QUEUE
            || oracle_queue.key() == DEFAULT_EPHEMERAL_TEST_QUEUE @ ClashError::InvalidOracleQueue
    )]
    pub oracle_queue: UncheckedAccount<'info>,
}

/// Requests the match seed from MagicBlock VRF. Retrying is allowed once a request has
/// been pending for `SEED_RETRY_SECS`; the callback accepts only the latest request.
pub fn request_seed(ctx: Context<RequestSeed>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let match_key = ctx.accounts.match_account.key();
    let game = &mut ctx.accounts.match_account;
    game.seat_of(ctx.accounts.payer.key)?;
    match game.status {
        MatchStatus::Ready => {}
        MatchStatus::AwaitingSeed => require!(
            now >= game.vrf_requested_at.saturating_add(SEED_RETRY_SECS),
            ClashError::SeedPending
        ),
        _ => return err!(ClashError::InvalidMatchState),
    }
    game.vrf_nonce = game
        .vrf_nonce
        .checked_add(1)
        .ok_or(ClashError::MathOverflow)?;
    game.vrf_requested_at = now;
    game.status = MatchStatus::AwaitingSeed;

    let nonce = game.vrf_nonce;
    let caller_seed =
        solana_sha256_hasher::hashv(&[match_key.as_ref(), &nonce.to_le_bytes()]).to_bytes();
    let ix = create_request_randomness_ix_const(
        RequestRandomnessParams {
            payer: ctx.accounts.payer.key(),
            oracle_queue: ctx.accounts.oracle_queue.key(),
            callback_program_id: crate::ID,
            callback_discriminator: crate::instruction::SeedCallback::DISCRIMINATOR.to_vec(),
            caller_seed,
            accounts_metas: Some(vec![SerializableAccountMeta {
                pubkey: match_key,
                is_signer: false,
                is_writable: true,
            }]),
            callback_args: Some(nonce.to_le_bytes().to_vec()),
        },
        PROGRAM_IDENTITY,
    );
    ctx.accounts
        .invoke_signed_vrf(&ctx.accounts.payer.to_account_info(), &ix)?;
    Ok(())
}

#[vrf_callback]
#[derive(Accounts)]
pub struct SeedCallback<'info> {
    #[account(mut)]
    pub match_account: Account<'info, Match>,
}

/// VRF fulfillment. Authenticated by the scoped VRF identity signer injected by
/// `#[vrf_callback]`; bound to the latest request by its nonce, so a late or duplicate
/// callback cannot restart a match.
pub fn seed_callback(ctx: Context<SeedCallback>, randomness: [u8; 32], nonce: u64) -> Result<()> {
    let game = &mut ctx.accounts.match_account;
    require!(
        game.status == MatchStatus::AwaitingSeed && nonce == game.vrf_nonce,
        ClashError::StaleRandomness
    );
    game.start(randomness, Clock::get()?.unix_timestamp);
    Ok(())
}

#[derive(Accounts)]
pub struct PlayMove<'info> {
    pub signer: Signer<'info>,
    #[account(mut)]
    pub match_account: Account<'info, Match>,
}

/// Commits `sha256(match || round || seat || card || direction || salt)`. The second commit
/// of a round snapshots all six prices and opens the price window. Remaining accounts: the
/// six price feeds in asset order.
pub fn commit_move<'info>(
    ctx: Context<'info, PlayMove<'info>>,
    round: u8,
    commitment: [u8; 32],
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let feeds = ctx.remaining_accounts;
    let game = &mut ctx.accounts.match_account;
    let seat = game.seat_of(ctx.accounts.signer.key)?;
    require!(
        game.status == MatchStatus::Active,
        ClashError::InvalidMatchState
    );
    require!(round == game.round, ClashError::WrongRound);
    require!(game.phase == Phase::Commit, ClashError::WrongPhase);
    require!(now <= game.phase_deadline, ClashError::DeadlinePassed);
    game.record_commit(seat, commitment)?;
    game.progress(now, &mut || {
        read_prices(feeds, now, MAX_PRICE_AGE_SECS, MAX_PRICE_SKEW_SECS)
    })?;
    Ok(())
}

/// Reveals the committed move once the window has closed. The first reveal after the
/// window snapshots the closing prices; the last one settles the round.
pub fn reveal_move<'info>(
    ctx: Context<'info, PlayMove<'info>>,
    round: u8,
    card: u8,
    direction: u8,
    salt: [u8; 32],
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let feeds = ctx.remaining_accounts;
    let match_key = ctx.accounts.match_account.key();
    let game = &mut ctx.accounts.match_account;
    let seat = game.seat_of(ctx.accounts.signer.key)?;
    require!(
        game.status == MatchStatus::Active,
        ClashError::InvalidMatchState
    );
    let mut prices = || read_prices(feeds, now, MAX_PRICE_AGE_SECS, MAX_PRICE_SKEW_SECS);
    game.progress(now, &mut prices)?;
    require!(round == game.round, ClashError::WrongRound);
    require!(now <= game.phase_deadline, ClashError::DeadlinePassed);
    game.record_reveal(&match_key, seat, card, direction, &salt)?;
    game.progress(now, &mut prices)?;
    Ok(())
}

#[derive(Accounts)]
pub struct Advance<'info> {
    pub signer: Signer<'info>,
    #[account(mut)]
    pub match_account: Account<'info, Match>,
}

/// Permissionless crank: applies deadlines (forfeits, window close) and voids a match whose
/// randomness never arrived. Lets either player, or any keeper, finish an abandoned match.
pub fn advance<'info>(ctx: Context<'info, Advance<'info>>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let feeds = ctx.remaining_accounts;
    let game = &mut ctx.accounts.match_account;
    let changed = match game.status {
        MatchStatus::Ready | MatchStatus::AwaitingSeed
            if now > game.delegated_at.saturating_add(SEED_VOID_SECS) =>
        {
            game.void(now);
            true
        }
        MatchStatus::Active => {
            let progressed = game.progress(now, &mut || {
                read_prices(feeds, now, MAX_PRICE_AGE_SECS, MAX_PRICE_SKEW_SECS)
            });
            match progressed {
                Ok(changed) => changed,
                // A match that cannot advance long after its deadline (a feed account
                // missing or substituted, a moved oracle) is voided so both stakes can still
                // be refunded.
                Err(_) if now > game.phase_deadline.saturating_add(STALL_VOID_SECS) => {
                    game.void(now);
                    true
                }
                Err(error) => return Err(error),
            }
        }
        _ => false,
    };
    require!(changed, ClashError::NothingToAdvance);
    Ok(())
}

#[derive(Accounts)]
pub struct RotateSessionKey<'info> {
    pub player: Signer<'info>,
    #[account(mut)]
    pub match_account: Account<'info, Match>,
}

/// Replaces a seat's session key, for a lost device or a leaked key. Only the seat's wallet
/// may do this, on the base layer before delegation or on the ER during play.
pub fn rotate_session_key(ctx: Context<RotateSessionKey>, new_key: Pubkey) -> Result<()> {
    let game = &mut ctx.accounts.match_account;
    let seat = game
        .players
        .iter()
        .position(|player| player == ctx.accounts.player.key)
        .ok_or(ClashError::NotAPlayer)?;
    require!(
        !matches!(game.status, MatchStatus::Finished | MatchStatus::Voided),
        ClashError::InvalidMatchState
    );
    require!(
        new_key != Pubkey::default()
            && !game.players.contains(&new_key)
            && !game.session_keys.contains(&new_key),
        ClashError::InvalidSessionKey
    );
    game.session_keys[seat] = new_key;
    Ok(())
}
