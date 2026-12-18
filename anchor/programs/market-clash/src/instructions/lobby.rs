//! Base-layer match lifecycle before delegation: create, join, cancel. Loadout ownership is
//! verified here, when the cards are locked in, and snapshotted into the match.

use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};
use anchor_spl::token_interface::{Token2022, TokenAccount};

use crate::constants::*;
use crate::errors::ClashError;
use crate::state::Card;
use crate::state::{CardSnapshot, Config, Match, MatchStatus, Move, Phase, Profile, NO_WINNER};

#[event]
pub struct MatchCreated {
    pub match_account: Pubkey,
    pub match_id: u64,
    pub creator: Pubkey,
    pub invited: Pubkey,
    pub stake_lamports: u64,
}

#[event]
pub struct MatchJoined {
    pub match_account: Pubkey,
    pub opponent: Pubkey,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug)]
pub struct CreateMatchArgs {
    pub nonce: u64,
    pub window_secs: u16,
    pub stake_lamports: u64,
    /// Default pubkey for an open match; otherwise the only wallet that may join.
    pub invited: Pubkey,
    pub validator: Pubkey,
    pub session_key: Pubkey,
}

#[derive(Accounts)]
#[instruction(args: CreateMatchArgs)]
pub struct CreateMatch<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        seeds = [PROFILE_SEED, creator.key().as_ref()],
        bump = profile.bump,
        constraint = profile.authority == creator.key() @ ClashError::AccountMismatch
    )]
    pub profile: Account<'info, Profile>,
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(
        init,
        payer = creator,
        space = 8 + Match::INIT_SPACE,
        seeds = [MATCH_SEED, creator.key().as_ref(), &args.nonce.to_le_bytes()],
        bump
    )]
    pub match_account: Box<Account<'info, Match>>,
    #[account(mut, seeds = [VAULT_SEED, match_account.key().as_ref()], bump)]
    pub vault: SystemAccount<'info>,
    pub system_program: Program<'info, System>,
}

pub fn create_match<'info>(
    ctx: Context<'info, CreateMatch<'info>>,
    args: CreateMatchArgs,
) -> Result<()> {
    require!(
        (MIN_WINDOW_SECS..=MAX_WINDOW_SECS).contains(&args.window_secs),
        ClashError::InvalidWindow
    );
    validate_stake(args.stake_lamports)?;
    require!(
        ctx.accounts.config.allows_validator(&args.validator),
        ClashError::ValidatorNotAllowed
    );
    let creator = ctx.accounts.creator.key();
    require!(
        args.session_key != creator && args.session_key != Pubkey::default(),
        ClashError::InvalidSessionKey
    );
    require!(args.invited != creator, ClashError::CannotJoinOwnMatch);

    let loadout = verify_loadout(&creator, ctx.remaining_accounts)?;
    deposit_stake(
        &ctx.accounts.creator,
        &ctx.accounts.vault,
        &ctx.accounts.system_program,
        args.stake_lamports,
    )?;

    let config = &mut ctx.accounts.config;
    config.matches_created = config
        .matches_created
        .checked_add(1)
        .ok_or(ClashError::MathOverflow)?;
    let match_id = config.matches_created;

    let now = Clock::get()?.unix_timestamp;
    let match_key = ctx.accounts.match_account.key();
    let m = &mut ctx.accounts.match_account;
    m.creator = creator;
    m.nonce = args.nonce;
    m.match_id = match_id;
    m.bump = ctx.bumps.match_account;
    m.vault_bump = ctx.bumps.vault;
    m.status = MatchStatus::Open;
    m.validator = args.validator;
    m.invited = args.invited;
    m.stake_lamports = args.stake_lamports;
    m.window_secs = args.window_secs;
    m.created_at = now;
    m.players = [creator, Pubkey::default()];
    m.session_keys = [args.session_key, Pubkey::default()];
    m.loadouts = [loadout, [CardSnapshot::default(); LOADOUT_SIZE]];
    m.phase = Phase::Commit;
    m.moves = [[Move::default(); ROUNDS]; SEATS];
    m.winner = NO_WINNER;

    emit!(MatchCreated {
        match_account: match_key,
        match_id,
        creator,
        invited: args.invited,
        stake_lamports: args.stake_lamports,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct JoinMatch<'info> {
    #[account(mut)]
    pub opponent: Signer<'info>,
    #[account(
        seeds = [PROFILE_SEED, opponent.key().as_ref()],
        bump = profile.bump,
        constraint = profile.authority == opponent.key() @ ClashError::AccountMismatch
    )]
    pub profile: Account<'info, Profile>,
    #[account(
        mut,
        seeds = [MATCH_SEED, match_account.creator.as_ref(), &match_account.nonce.to_le_bytes()],
        bump = match_account.bump
    )]
    pub match_account: Box<Account<'info, Match>>,
    #[account(mut, seeds = [VAULT_SEED, match_account.key().as_ref()], bump = match_account.vault_bump)]
    pub vault: SystemAccount<'info>,
    pub system_program: Program<'info, System>,
}

/// `match_id` is the serial the joiner saw: it binds the join to the terms (stake, window,
/// validator, creator loadout) of that exact match.
pub fn join_match<'info>(
    ctx: Context<'info, JoinMatch<'info>>,
    match_id: u64,
    session_key: Pubkey,
) -> Result<()> {
    let opponent = ctx.accounts.opponent.key();
    let m = &ctx.accounts.match_account;
    require!(m.status == MatchStatus::Open, ClashError::InvalidMatchState);
    require!(m.match_id == match_id, ClashError::MatchChanged);
    require!(opponent != m.creator, ClashError::CannotJoinOwnMatch);
    require!(
        m.invited == Pubkey::default() || m.invited == opponent,
        ClashError::NotInvited
    );
    // Every acting key must map to exactly one seat.
    require!(
        session_key != Pubkey::default()
            && session_key != opponent
            && session_key != m.creator
            && session_key != m.session_keys[0]
            && m.session_keys[0] != opponent,
        ClashError::InvalidSessionKey
    );

    let loadout = verify_loadout(&opponent, ctx.remaining_accounts)?;
    let stake = m.stake_lamports;
    deposit_stake(
        &ctx.accounts.opponent,
        &ctx.accounts.vault,
        &ctx.accounts.system_program,
        stake,
    )?;

    let match_key = ctx.accounts.match_account.key();
    let m = &mut ctx.accounts.match_account;
    m.players[1] = opponent;
    m.session_keys[1] = session_key;
    m.loadouts[1] = loadout;
    m.status = MatchStatus::Ready;
    // Delegation follows in the same transaction; the void timer starts now.
    m.delegated_at = Clock::get()?.unix_timestamp;

    emit!(MatchJoined {
        match_account: match_key,
        opponent,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct CancelMatch<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        mut,
        close = creator,
        has_one = creator,
        seeds = [MATCH_SEED, creator.key().as_ref(), &match_account.nonce.to_le_bytes()],
        bump = match_account.bump
    )]
    pub match_account: Box<Account<'info, Match>>,
    #[account(mut, seeds = [VAULT_SEED, match_account.key().as_ref()], bump = match_account.vault_bump)]
    pub vault: SystemAccount<'info>,
    pub system_program: Program<'info, System>,
}

pub fn cancel_match(ctx: Context<CancelMatch>) -> Result<()> {
    require!(
        ctx.accounts.match_account.status == MatchStatus::Open,
        ClashError::InvalidMatchState
    );
    let match_key = ctx.accounts.match_account.key();
    let amount = ctx.accounts.vault.lamports();
    pay_from_vault(
        &ctx.accounts.vault,
        &ctx.accounts.creator.to_account_info(),
        &ctx.accounts.system_program,
        &match_key,
        ctx.accounts.match_account.vault_bump,
        amount,
    )
}

fn validate_stake(stake: u64) -> Result<()> {
    require!(
        stake == 0 || (MIN_STAKE_LAMPORTS..=MAX_STAKE_LAMPORTS).contains(&stake),
        ClashError::InvalidStake
    );
    Ok(())
}

fn deposit_stake<'info>(
    from: &Signer<'info>,
    vault: &SystemAccount<'info>,
    system_program: &Program<'info, System>,
    amount: u64,
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    transfer(
        CpiContext::new(
            system_program.key(),
            Transfer {
                from: from.to_account_info(),
                to: vault.to_account_info(),
            },
        ),
        amount,
    )
}

/// Moves lamports out of a match vault, signed with the vault's seeds.
pub fn pay_from_vault<'info>(
    vault: &SystemAccount<'info>,
    to: &AccountInfo<'info>,
    system_program: &Program<'info, System>,
    match_key: &Pubkey,
    vault_bump: u8,
    amount: u64,
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    let seeds: &[&[&[u8]]] = &[&[VAULT_SEED, match_key.as_ref(), &[vault_bump]]];
    transfer(
        CpiContext::new_with_signer(
            system_program.key(),
            Transfer {
                from: vault.to_account_info(),
                to: to.clone(),
            },
            seeds,
        ),
        amount,
    )
}

/// Verifies `[card PDA, token account] x 3` in `remaining`: each card is a genuine Market
/// Clash card whose Token-2022 account holds exactly one token owned by `owner`.
pub fn verify_loadout(
    owner: &Pubkey,
    remaining: &[AccountInfo],
) -> Result<[CardSnapshot; LOADOUT_SIZE]> {
    require!(
        remaining.len() == LOADOUT_SIZE * 2,
        ClashError::InvalidLoadout
    );
    let mut loadout = [CardSnapshot::default(); LOADOUT_SIZE];
    for (slot, pair) in remaining.chunks_exact(2).enumerate() {
        let (card_info, token_info) = (&pair[0], &pair[1]);

        require_keys_eq!(*card_info.owner, crate::ID, ClashError::InvalidLoadout);
        let card = Card::try_deserialize(&mut &card_info.try_borrow_data()?[..])?;
        let expected = Pubkey::create_program_address(
            &[CARD_SEED, card.mint.as_ref(), &[card.bump]],
            &crate::ID,
        )
        .map_err(|_| error!(ClashError::InvalidLoadout))?;
        require_keys_eq!(expected, *card_info.key, ClashError::InvalidLoadout);

        require_keys_eq!(*token_info.owner, Token2022::id(), ClashError::CardNotOwned);
        let token = TokenAccount::try_deserialize(&mut &token_info.try_borrow_data()?[..])?;
        require!(
            token.mint == card.mint && token.owner == *owner && token.amount == 1,
            ClashError::CardNotOwned
        );
        require!(
            loadout[..slot].iter().all(|c| c.mint != card.mint),
            ClashError::InvalidLoadout
        );
        loadout[slot] = CardSnapshot {
            mint: card.mint,
            asset: card.asset,
            rarity: card.rarity,
        };
    }
    Ok(loadout)
}
