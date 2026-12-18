//! Market Clash: 1v1 trading-card battles settled by live market prices.
//!
//! The rules (`game`) and the account state machine (`state`) are pure and unit-tested;
//! instructions are layered on top of them (see docs/onchain.md).

use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod game;
pub mod state;

declare_id!("9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4");

#[program]
pub mod market_clash {}
