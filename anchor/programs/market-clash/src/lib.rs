//! Market Clash: 1v1 trading-card battles settled by live market prices.
//!
//! Lifecycle (see docs/onchain.md):
//! - Base layer: config, profiles, card NFTs, match lobby (create/join/cancel), delegation,
//!   settlement and reward claims.
//! - Ephemeral Rollup: VRF seed, commit-reveal rounds priced by the MagicBlock oracle,
//!   deadline crank, and commit-and-undelegate back to Solana.

use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::ephemeral;

pub mod constants;
pub mod errors;
pub mod game;
pub mod instructions;
pub mod state;

use instructions::*;

declare_id!("9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4");

#[ephemeral]
#[program]
pub mod market_clash {
    use super::*;

    pub fn initialize_config(
        ctx: Context<InitializeConfig>,
        metadata_base_uri: String,
        validators: Vec<Pubkey>,
    ) -> Result<()> {
        instructions::admin::initialize_config(ctx, metadata_base_uri, validators)
    }

    pub fn update_config(
        ctx: Context<UpdateConfig>,
        metadata_base_uri: Option<String>,
        validators: Option<Vec<Pubkey>>,
    ) -> Result<()> {
        instructions::admin::update_config(ctx, metadata_base_uri, validators)
    }

    pub fn create_profile(ctx: Context<CreateProfile>) -> Result<()> {
        instructions::cards::create_profile(ctx)
    }

    pub fn claim_starter_card(ctx: Context<ClaimStarterCard>, slot: u8) -> Result<()> {
        instructions::cards::claim_starter_card(ctx, slot)
    }

    pub fn create_match<'info>(
        ctx: Context<'info, CreateMatch<'info>>,
        args: CreateMatchArgs,
    ) -> Result<()> {
        instructions::lobby::create_match(ctx, args)
    }

    pub fn join_match<'info>(
        ctx: Context<'info, JoinMatch<'info>>,
        match_id: u64,
        session_key: Pubkey,
    ) -> Result<()> {
        instructions::lobby::join_match(ctx, match_id, session_key)
    }

    pub fn cancel_match(ctx: Context<CancelMatch>) -> Result<()> {
        instructions::lobby::cancel_match(ctx)
    }

    pub fn delegate_match(ctx: Context<DelegateMatch>, nonce: u64) -> Result<()> {
        instructions::delegation::delegate_match(ctx, nonce)
    }

    pub fn request_seed(ctx: Context<RequestSeed>) -> Result<()> {
        instructions::play::request_seed(ctx)
    }

    pub fn seed_callback(
        ctx: Context<SeedCallback>,
        randomness: [u8; 32],
        nonce: u64,
    ) -> Result<()> {
        instructions::play::seed_callback(ctx, randomness, nonce)
    }

    pub fn commit_move<'info>(
        ctx: Context<'info, PlayMove<'info>>,
        round: u8,
        commitment: [u8; 32],
    ) -> Result<()> {
        instructions::play::commit_move(ctx, round, commitment)
    }

    pub fn reveal_move<'info>(
        ctx: Context<'info, PlayMove<'info>>,
        round: u8,
        card: u8,
        direction: u8,
        salt: [u8; 32],
    ) -> Result<()> {
        instructions::play::reveal_move(ctx, round, card, direction, salt)
    }

    pub fn advance<'info>(ctx: Context<'info, Advance<'info>>) -> Result<()> {
        instructions::play::advance(ctx)
    }

    pub fn rotate_session_key(ctx: Context<RotateSessionKey>, new_key: Pubkey) -> Result<()> {
        instructions::play::rotate_session_key(ctx, new_key)
    }

    pub fn finish_match(ctx: Context<FinishMatch>) -> Result<()> {
        instructions::delegation::finish_match(ctx)
    }

    pub fn settle_match(ctx: Context<SettleMatch>) -> Result<()> {
        instructions::settle::settle_match(ctx)
    }

    pub fn claim_reward(ctx: Context<ClaimReward>) -> Result<()> {
        instructions::settle::claim_reward(ctx)
    }
}
