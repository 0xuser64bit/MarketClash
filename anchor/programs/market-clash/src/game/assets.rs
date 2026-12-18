//! The tradable assets a card can represent, each bound to one MagicBlock Pricing Oracle
//! feed. The feed address is the PDA `[b"price_feed", b"pyth-lazer", <lazer id>]` under the
//! oracle program; addresses are fixed here so a client can never substitute a feed.

use anchor_lang::prelude::*;

/// MagicBlock real-time pricing oracle (republishes Pyth Lazer on the ER).
pub const ORACLE_PROGRAM_ID: Pubkey = pubkey!("PriCems5tHihc6UDXDjzjeawomAwBduWMGAi8ZUjppd");

#[derive(Clone, Copy, Debug)]
pub struct Asset {
    pub symbol: &'static str,
    pub lazer_id: u32,
    pub feed: Pubkey,
}

/// Index order is part of the protocol: card `asset` bytes and price arrays use it.
pub const ASSETS: [Asset; 6] = [
    Asset {
        symbol: "SOL",
        lazer_id: 6,
        feed: pubkey!("ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu"),
    },
    Asset {
        symbol: "BTC",
        lazer_id: 1,
        feed: pubkey!("71wtTRDY8Gxgw56bXFt2oc6qeAbTxzStdNiC425Z51sr"),
    },
    Asset {
        symbol: "ETH",
        lazer_id: 2,
        feed: pubkey!("5vaYr1hpv8yrSpu8w3K95x22byYxUJCCNCSYJtqVWPvG"),
    },
    Asset {
        symbol: "BONK",
        lazer_id: 9,
        feed: pubkey!("4WWpu2fva3uZjmZS95fezYFfoydmYi3PU7ApnqG9cYss"),
    },
    Asset {
        symbol: "WIF",
        lazer_id: 10,
        feed: pubkey!("Cy6KSY9DCcJ5HiKL3H4ir6XiSC1PczCCJj7LEe9Y8A7x"),
    },
    Asset {
        symbol: "JUP",
        lazer_id: 92,
        feed: pubkey!("G2kZYbT2e2qig54RH8FY6G5ihq1QsxTZsNVuAZMV7AW2"),
    },
];

pub const ASSET_COUNT: usize = ASSETS.len();

pub fn asset(index: u8) -> Option<&'static Asset> {
    ASSETS.get(index as usize)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn feed_addresses_are_the_oracle_pdas() {
        for asset in ASSETS {
            let id = asset.lazer_id.to_string();
            let (expected, _) = Pubkey::find_program_address(
                &[b"price_feed", b"pyth-lazer", id.as_bytes()],
                &ORACLE_PROGRAM_ID,
            );
            assert_eq!(asset.feed, expected, "{} feed address", asset.symbol);
        }
    }
}
