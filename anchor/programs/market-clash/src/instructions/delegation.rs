//! Moving a match between Solana and its Ephemeral Rollup. Delegation runs on the base layer
//! right after join; commit-and-undelegate runs on the ER once the result is final.

use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::{commit, delegate};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::{FoldableIntentBuilder, MagicIntentBundleBuilder};

use crate::constants::*;
use crate::errors::ClashError;
use crate::state::{Match, MatchStatus};

#[delegate]
#[derive(Accounts)]
#[instruction(nonce: u64)]
pub struct DelegateMatch<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: the match PDA, bound by seeds; its state is checked by deserializing it below.
    #[account(
        mut,
        del,
        seeds = [MATCH_SEED, creator.key().as_ref(), &nonce.to_le_bytes()],
        bump
    )]
    pub match_account: UncheckedAccount<'info>,
    /// CHECK: only used as a seed; the deserialized match must name it as creator.
    pub creator: UncheckedAccount<'info>,
}

pub fn delegate_match(ctx: Context<DelegateMatch>, nonce: u64) -> Result<()> {
    let game = {
        require_keys_eq!(
            *ctx.accounts.match_account.owner,
            crate::ID,
            ClashError::InvalidMatchState
        );
        let data = ctx.accounts.match_account.try_borrow_data()?;
        Match::try_deserialize(&mut &data[..])?
    };
    require!(
        game.status == MatchStatus::Ready,
        ClashError::InvalidMatchState
    );
    require!(
        game.is_player(ctx.accounts.payer.key),
        ClashError::NotAPlayer
    );
    require_keys_eq!(
        game.creator,
        ctx.accounts.creator.key(),
        ClashError::AccountMismatch
    );

    let creator = ctx.accounts.creator.key();
    let nonce_bytes = nonce.to_le_bytes();
    ctx.accounts.delegate_match_account(
        &ctx.accounts.payer,
        &[MATCH_SEED, creator.as_ref(), &nonce_bytes],
        DelegateConfig {
            validator: Some(game.validator),
            ..DelegateConfig::default()
        },
    )?;
    Ok(())
}

#[commit]
#[derive(Accounts)]
pub struct FinishMatch<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub match_account: Account<'info, Match>,
}

/// Commits the final state and returns the match to Solana. Permissionless: the result is
/// already final, and settlement on the base layer pays out from it.
pub fn finish_match(ctx: Context<FinishMatch>) -> Result<()> {
    require!(
        matches!(
            ctx.accounts.match_account.status,
            MatchStatus::Finished | MatchStatus::Voided
        ),
        ClashError::InvalidMatchState
    );
    MagicIntentBundleBuilder::new(
        ctx.accounts.payer.to_account_info(),
        ctx.accounts.magic_context.to_account_info(),
        ctx.accounts.magic_program.to_account_info(),
    )
    .commit_and_undelegate(&[ctx.accounts.match_account.to_account_info()])
    .build_and_invoke()?;
    Ok(())
}
