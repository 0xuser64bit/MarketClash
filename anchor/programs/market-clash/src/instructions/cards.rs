//! Profiles and card minting. Every card is a Token-2022 NFT (decimals 0, supply 1, mint
//! authority revoked) carrying its own metadata, plus a `Card` PDA that the program trusts.

use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token_2022::spl_token_2022::instruction::AuthorityType;
use anchor_spl::token_interface::{
    mint_to, set_authority, token_metadata_initialize, Mint, MintTo, SetAuthority, Token2022,
    TokenAccount, TokenMetadataInitialize,
};

use crate::constants::*;
use crate::errors::ClashError;
use crate::game::cards::{card_name, card_uri, starter_template};
use crate::state::{Card, Config, Profile, ORIGIN_STARTER};

#[event]
pub struct CardMinted {
    pub mint: Pubkey,
    pub owner: Pubkey,
    pub asset: u8,
    pub rarity: u8,
    pub serial: u64,
    pub origin: u8,
}

#[derive(Accounts)]
pub struct CreateProfile<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + Profile::INIT_SPACE,
        seeds = [PROFILE_SEED, authority.key().as_ref()],
        bump
    )]
    pub profile: Account<'info, Profile>,
    pub system_program: Program<'info, System>,
}

pub fn create_profile(ctx: Context<CreateProfile>) -> Result<()> {
    let profile = &mut ctx.accounts.profile;
    profile.authority = ctx.accounts.authority.key();
    profile.rating = STARTING_RATING;
    profile.created_at = Clock::get()?.unix_timestamp;
    profile.bump = ctx.bumps.profile;
    Ok(())
}

#[derive(Accounts)]
pub struct ClaimStarterCard<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        mut,
        seeds = [PROFILE_SEED, authority.key().as_ref()],
        bump = profile.bump,
        has_one = authority
    )]
    pub profile: Box<Account<'info, Profile>>,
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,
    /// CHECK: PDA that signs mint and metadata CPIs; holds no data.
    #[account(seeds = [MINT_AUTHORITY_SEED], bump)]
    pub mint_authority: UncheckedAccount<'info>,
    #[account(
        init,
        payer = authority,
        mint::decimals = 0,
        mint::authority = mint_authority,
        mint::token_program = token_program,
        extensions::metadata_pointer::authority = mint_authority,
        extensions::metadata_pointer::metadata_address = mint,
    )]
    pub mint: Box<InterfaceAccount<'info, Mint>>,
    #[account(
        init,
        payer = authority,
        associated_token::mint = mint,
        associated_token::authority = authority,
        associated_token::token_program = token_program,
    )]
    pub token_account: Box<InterfaceAccount<'info, TokenAccount>>,
    #[account(
        init,
        payer = authority,
        space = 8 + Card::INIT_SPACE,
        seeds = [CARD_SEED, mint.key().as_ref()],
        bump
    )]
    pub card: Box<Account<'info, Card>>,
    pub token_program: Program<'info, Token2022>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn claim_starter_card(ctx: Context<ClaimStarterCard>, slot: u8) -> Result<()> {
    let (asset, rarity) = starter_template(slot).ok_or(ClashError::InvalidStarterSlot)?;
    let bit = 1u8 << slot;
    require!(
        ctx.accounts.profile.starter_claimed & bit == 0,
        ClashError::StarterAlreadyClaimed
    );
    ctx.accounts.profile.starter_claimed |= bit;

    let accounts = ctx.accounts;
    mint_card(
        MintCardAccounts {
            payer: accounts.authority.to_account_info(),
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
            origin: ORIGIN_STARTER,
        },
    )
}

pub struct MintCardAccounts<'info> {
    pub payer: AccountInfo<'info>,
    pub mint: AccountInfo<'info>,
    pub token_account: AccountInfo<'info>,
    pub mint_authority: AccountInfo<'info>,
    pub token_program: AccountInfo<'info>,
    pub system_program: AccountInfo<'info>,
}

pub struct CardTemplate {
    pub asset: u8,
    pub rarity: u8,
    pub origin: u8,
}

/// Bytes the token-metadata TLV entry adds to the mint: 4 (type + length) + update
/// authority 32 + mint 32 + three length-prefixed strings + an empty additional-fields vec.
fn metadata_tlv_len(name: &str, symbol: &str, uri: &str) -> usize {
    4 + 32 + 32 + 4 + name.len() + 4 + symbol.len() + 4 + uri.len() + 4
}

/// Writes metadata onto an initialized mint, mints exactly one token to the prepared
/// token account, revokes the mint authority and records the card.
#[allow(clippy::too_many_arguments)]
pub fn mint_card<'info>(
    accounts: MintCardAccounts<'info>,
    mint_authority_bump: u8,
    config: &mut Account<'info, Config>,
    profile: &mut Account<'info, Profile>,
    card: &mut Account<'info, Card>,
    card_bump: u8,
    template: CardTemplate,
) -> Result<()> {
    let serial = config
        .cards_minted
        .checked_add(1)
        .ok_or(ClashError::MathOverflow)?;
    config.cards_minted = serial;
    profile.cards_minted = profile
        .cards_minted
        .checked_add(1)
        .ok_or(ClashError::MathOverflow)?;

    let name = card_name(template.asset, template.rarity, serial);
    let uri = card_uri(&config.metadata_base_uri, template.asset, template.rarity);

    // Token-2022 reallocates the mint for the metadata entry; fund the larger size first.
    let new_len = accounts
        .mint
        .data_len()
        .checked_add(metadata_tlv_len(&name, CARD_SYMBOL, &uri))
        .ok_or(ClashError::MathOverflow)?;
    let required = Rent::get()?
        .minimum_balance(new_len)
        .saturating_sub(accounts.mint.lamports());
    if required > 0 {
        transfer(
            CpiContext::new(
                accounts.system_program.key(),
                Transfer {
                    from: accounts.payer.clone(),
                    to: accounts.mint.clone(),
                },
            ),
            required,
        )?;
    }

    let signer_seeds: &[&[&[u8]]] = &[&[MINT_AUTHORITY_SEED, &[mint_authority_bump]]];
    token_metadata_initialize(
        CpiContext::new_with_signer(
            accounts.token_program.key(),
            TokenMetadataInitialize {
                program_id: accounts.token_program.clone(),
                metadata: accounts.mint.clone(),
                update_authority: accounts.mint_authority.clone(),
                mint_authority: accounts.mint_authority.clone(),
                mint: accounts.mint.clone(),
            },
            signer_seeds,
        ),
        name,
        CARD_SYMBOL.to_string(),
        uri,
    )?;
    mint_to(
        CpiContext::new_with_signer(
            accounts.token_program.key(),
            MintTo {
                mint: accounts.mint.clone(),
                to: accounts.token_account.clone(),
                authority: accounts.mint_authority.clone(),
            },
            signer_seeds,
        ),
        1,
    )?;
    set_authority(
        CpiContext::new_with_signer(
            accounts.token_program.key(),
            SetAuthority {
                current_authority: accounts.mint_authority.clone(),
                account_or_mint: accounts.mint.clone(),
            },
            signer_seeds,
        ),
        AuthorityType::MintTokens,
        None,
    )?;

    let now = Clock::get()?.unix_timestamp;
    card.mint = accounts.mint.key();
    card.asset = template.asset;
    card.rarity = template.rarity;
    card.serial = serial;
    card.origin = template.origin;
    card.minted_by = profile.authority;
    card.minted_at = now;
    card.bump = card_bump;

    emit!(CardMinted {
        mint: card.mint,
        owner: profile.authority,
        asset: card.asset,
        rarity: card.rarity,
        serial,
        origin: card.origin,
    });
    Ok(())
}
