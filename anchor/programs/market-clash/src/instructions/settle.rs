//! Base-layer settlement after the match has been committed and undelegated: ratings, the
//! stake pot, and the winner's reward card. Session keys can never reach these paths.

use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_interface::{Mint, Token2022, TokenAccount};

use crate::constants::*;
use crate::errors::ClashError;
use crate::game::cards::reward_template;
use crate::game::scoring::rating_delta;
use crate::instructions::cards::{mint_card, CardTemplate, MintCardAccounts};
use crate::instructions::lobby::pay_from_vault;
use crate::state::{Card, Config, Match, MatchStatus, Profile, ORIGIN_REWARD};

#[event]
pub struct MatchSettled {
    pub match_account: Pubkey,
    pub winner: u8,
    pub totals: [i64; SEATS],
    pub pot_lamports: u64,
}

#[derive(Accounts)]
pub struct SettleMatch<'info> {
    pub caller: Signer<'info>,
    #[account(
        mut,
        seeds = [MATCH_SEED, match_account.creator.as_ref(), &match_account.nonce.to_le_bytes()],
        bump = match_account.bump
    )]
    pub match_account: Box<Account<'info, Match>>,
    #[account(mut, seeds = [VAULT_SEED, match_account.key().as_ref()], bump = match_account.vault_bump)]
    pub vault: SystemAccount<'info>,
    /// CHECK: payout destination only, bound to the seat's wallet. Not `SystemAccount`: a
    /// player who reassigns their wallet to another program must not be able to block
    /// settlement, and a system transfer may credit any writable account.
    #[account(mut, address = match_account.players[0] @ ClashError::AccountMismatch)]
    pub player_one: UncheckedAccount<'info>,
    /// CHECK: as `player_one`, for the second seat.
    #[account(mut, address = match_account.players[1] @ ClashError::AccountMismatch)]
    pub player_two: UncheckedAccount<'info>,
    #[account(
        mut,
        seeds = [PROFILE_SEED, match_account.players[0].as_ref()],
        bump = profile_one.bump
    )]
    pub profile_one: Box<Account<'info, Profile>>,
    #[account(
        mut,
        seeds = [PROFILE_SEED, match_account.players[1].as_ref()],
        bump = profile_two.bump
    )]
    pub profile_two: Box<Account<'info, Profile>>,
    pub system_program: Program<'info, System>,
}

/// Permissionless: anyone may settle a finished match; the outcome is already fixed.
pub fn settle_match(ctx: Context<SettleMatch>) -> Result<()> {
    let accounts = ctx.accounts;
    let match_key = accounts.match_account.key();
    let game = &mut accounts.match_account;
    require!(!game.settled, ClashError::AlreadySettled);
    require!(
        matches!(game.status, MatchStatus::Finished | MatchStatus::Voided),
        ClashError::InvalidMatchState
    );
    game.settled = true;

    let pot = accounts.vault.lamports();
    let players = [
        accounts.player_one.to_account_info(),
        accounts.player_two.to_account_info(),
    ];

    let winner = players.get(usize::from(game.winner));
    if let (MatchStatus::Finished, Some(winner)) = (game.status, winner) {
        pay_from_vault(
            &accounts.vault,
            winner,
            &accounts.system_program,
            &match_key,
            game.vault_bump,
            pot,
        )?;
    } else {
        // Draw or void: each seat gets its stake back; any dust goes to the second payout.
        let first = game.stake_lamports.min(pot);
        pay_from_vault(
            &accounts.vault,
            &players[0],
            &accounts.system_program,
            &match_key,
            game.vault_bump,
            first,
        )?;
        pay_from_vault(
            &accounts.vault,
            &players[1],
            &accounts.system_program,
            &match_key,
            game.vault_bump,
            pot - first,
        )?;
    }

    if game.status == MatchStatus::Finished {
        update_profiles(
            &mut accounts.profile_one,
            &mut accounts.profile_two,
            game.winner,
            game.totals,
        )?;
    }

    emit!(MatchSettled {
        match_account: match_key,
        winner: game.winner,
        totals: game.totals,
        pot_lamports: pot,
    });
    Ok(())
}

fn update_profiles(
    one: &mut Profile,
    two: &mut Profile,
    winner: u8,
    totals: [i64; SEATS],
) -> Result<()> {
    for (profile, total) in [(&mut *one, totals[0]), (&mut *two, totals[1])] {
        profile.matches_played = profile.matches_played.saturating_add(1);
        profile.total_pnl_cents = profile
            .total_pnl_cents
            .checked_add(total)
            .ok_or(ClashError::MathOverflow)?;
    }
    match winner {
        0 | 1 => {
            let (w, l) = if winner == 0 { (one, two) } else { (two, one) };
            let delta = rating_delta(w.rating, l.rating);
            w.wins = w.wins.saturating_add(1);
            l.losses = l.losses.saturating_add(1);
            w.rating = w.rating.saturating_add(delta);
            l.rating = l.rating.saturating_sub(delta).max(MIN_RATING);
        }
        _ => {
            one.draws = one.draws.saturating_add(1);
            two.draws = two.draws.saturating_add(1);
        }
    }
    Ok(())
}

#[derive(Accounts)]
pub struct ClaimReward<'info> {
    #[account(mut)]
    pub winner: Signer<'info>,
    #[account(
        mut,
        seeds = [MATCH_SEED, match_account.creator.as_ref(), &match_account.nonce.to_le_bytes()],
        bump = match_account.bump
    )]
    pub match_account: Box<Account<'info, Match>>,
    #[account(
        mut,
        seeds = [PROFILE_SEED, winner.key().as_ref()],
        bump = profile.bump
    )]
    pub profile: Box<Account<'info, Profile>>,
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    /// CHECK: PDA that signs mint and metadata CPIs; holds no data.
    #[account(seeds = [MINT_AUTHORITY_SEED], bump)]
    pub mint_authority: UncheckedAccount<'info>,
    #[account(
        init,
        payer = winner,
        mint::decimals = 0,
        mint::authority = mint_authority,
        mint::token_program = token_program,
        extensions::metadata_pointer::authority = mint_authority,
        extensions::metadata_pointer::metadata_address = mint,
    )]
    pub mint: Box<InterfaceAccount<'info, Mint>>,
    #[account(
        init,
        payer = winner,
        associated_token::mint = mint,
        associated_token::authority = winner,
        associated_token::token_program = token_program,
    )]
    pub token_account: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(
        init,
        payer = winner,
        space = 8 + Card::INIT_SPACE,
        seeds = [CARD_SEED, mint.key().as_ref()],
        bump
    )]
    pub card: Box<Account<'info, Card>>,
    pub token_program: Program<'info, Token2022>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

/// The winner's wallet (never a session key) mints one reward card. Its template is rolled
/// from the match's VRF seed, so the drop is verifiable and fixed before the match ends.
pub fn claim_reward(ctx: Context<ClaimReward>) -> Result<()> {
    let accounts = ctx.accounts;
    let game = &mut accounts.match_account;
    require!(
        game.settled && game.status == MatchStatus::Finished,
        ClashError::InvalidMatchState
    );
    let winner = game
        .players
        .get(usize::from(game.winner))
        .ok_or(ClashError::NotWinner)?;
    require_keys_eq!(*winner, accounts.winner.key(), ClashError::NotWinner);
    require!(game.reward_eligible(), ClashError::RewardNotEligible);
    require!(!game.reward_claimed, ClashError::RewardAlreadyClaimed);
    game.reward_claimed = true;

    let roll = solana_sha256_hasher::hashv(&[&game.seed, b"reward"]).to_bytes();
    let (asset, rarity) = reward_template(&roll);
    mint_card(
        MintCardAccounts {
            payer: accounts.winner.to_account_info(),
            mint: accounts.mint.to_account_info(),
            token_account: accounts.token_account.to_account_info(),
            mint_authority: accounts.mint_authority.to_account_info(),
            token_program: accounts.token_program.to_account_info(),
            system_program: accounts.system_program.to_account_info(),
        },
        ctx.bumps.mint_authority,
        &mut accounts.config,
        &mut accounts.profile,
        &mut accounts.card,
        ctx.bumps.card,
        CardTemplate {
            asset,
            rarity,
            origin: ORIGIN_REWARD,
        },
    )
}
