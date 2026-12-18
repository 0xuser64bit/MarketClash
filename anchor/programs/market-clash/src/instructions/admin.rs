use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ClashError;
use crate::state::Config;

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(mut, address = ADMIN @ ClashError::NotAdmin)]
    pub admin: Signer<'info>,
    #[account(
        init,
        payer = admin,
        space = 8 + Config::INIT_SPACE,
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Account<'info, Config>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump, has_one = admin @ ClashError::NotAdmin)]
    pub config: Account<'info, Config>,
}

fn validator_list(validators: &[Pubkey]) -> Result<[Pubkey; MAX_VALIDATORS]> {
    require!(
        validators.len() <= MAX_VALIDATORS,
        ClashError::TooManyValidators
    );
    let mut list = [Pubkey::default(); MAX_VALIDATORS];
    list[..validators.len()].copy_from_slice(validators);
    Ok(list)
}

pub fn initialize_config(
    ctx: Context<InitializeConfig>,
    metadata_base_uri: String,
    validators: Vec<Pubkey>,
) -> Result<()> {
    require!(
        metadata_base_uri.len() <= MAX_BASE_URI_LEN,
        ClashError::BaseUriTooLong
    );
    let config = &mut ctx.accounts.config;
    config.admin = ctx.accounts.admin.key();
    config.metadata_base_uri = metadata_base_uri;
    config.allowed_validators = validator_list(&validators)?;
    config.cards_minted = 0;
    config.matches_created = 0;
    config.bump = ctx.bumps.config;
    Ok(())
}

pub fn update_config(
    ctx: Context<UpdateConfig>,
    metadata_base_uri: Option<String>,
    validators: Option<Vec<Pubkey>>,
) -> Result<()> {
    let config = &mut ctx.accounts.config;
    if let Some(uri) = metadata_base_uri {
        require!(uri.len() <= MAX_BASE_URI_LEN, ClashError::BaseUriTooLong);
        config.metadata_base_uri = uri;
    }
    if let Some(validators) = validators {
        config.allowed_validators = validator_list(&validators)?;
    }
    Ok(())
}
