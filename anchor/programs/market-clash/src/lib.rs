//! Market Clash onchain program.
//!
//! Intentionally instruction-less: this crate establishes the program identity, build and
//! test infrastructure only. Instructions (card ownership, match settlement, MagicBlock
//! delegation, VRF) are added with their features, following docs/onchain.md.

use anchor_lang::prelude::*;

declare_id!("9XvWmQJ3LhWn9N2BPJPSh2XrjPeVRpGSqMBJqzkwQuY4");

#[program]
pub mod market_clash {}
