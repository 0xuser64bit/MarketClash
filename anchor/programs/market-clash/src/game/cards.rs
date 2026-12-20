//! Card templates: an asset plus a rarity. Stats derive from the rarity, so a card account
//! only stores the two bytes that identify its template.

use super::assets::{asset, ASSET_COUNT};

pub const RARITY_COUNT: u8 = 4;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RarityStats {
    pub name: &'static str,
    /// Position multiplier applied to the price move.
    pub leverage: i64,
    /// Largest loss a round can book with this card, in cents.
    pub stop_loss_cents: i64,
}

/// Index = rarity byte. Higher rarities trade more aggressively with a tighter stop.
pub const RARITIES: [RarityStats; RARITY_COUNT as usize] = [
    RarityStats {
        name: "Common",
        leverage: 20,
        stop_loss_cents: 40_000,
    },
    RarityStats {
        name: "Rare",
        leverage: 30,
        stop_loss_cents: 35_000,
    },
    RarityStats {
        name: "Epic",
        leverage: 40,
        stop_loss_cents: 30_000,
    },
    RarityStats {
        name: "Legendary",
        leverage: 50,
        stop_loss_cents: 25_000,
    },
];

pub fn rarity(index: u8) -> Option<&'static RarityStats> {
    RARITIES.get(index as usize)
}

pub fn is_valid_template(asset_index: u8, rarity_index: u8) -> bool {
    (asset_index as usize) < ASSET_COUNT && rarity_index < RARITY_COUNT
}

/// Starter pack: one common card per blue-chip asset (SOL, BTC, ETH).
pub fn starter_template(slot: u8) -> Option<(u8, u8)> {
    match slot {
        0 => Some((0, 0)),
        1 => Some((1, 0)),
        2 => Some((2, 0)),
        _ => None,
    }
}

/// A uniform rarity roll in `0..1000`, or `None` when the sample is rejected.
/// Accepting only below 65,000 (650 full cycles of 1000) removes modulo bias.
fn rarity_roll(value: u16) -> Option<u16> {
    (value < 65_000).then_some(value % 1000)
}

/// A uniform asset roll in `0..ASSET_COUNT`, or `None` when the sample is rejected.
/// Accepting only below 252 (42 full cycles of 6) removes modulo bias.
fn asset_roll(value: u8) -> Option<u8> {
    (value < 252).then_some(value % ASSET_COUNT as u8)
}

/// Reward roll from 32 random bytes: rarity 50/30/15/5 %, asset uniform.
pub fn reward_template(random: &[u8; 32]) -> (u8, u8) {
    let mut rarity_sample: Option<u16> = None;
    let mut index = 0;
    while index + 1 < 16 {
        let value = u16::from_le_bytes([random[index], random[index + 1]]);
        if let Some(roll) = rarity_roll(value) {
            rarity_sample = Some(roll);
            break;
        }
        index += 2;
    }
    let rarity = match rarity_sample {
        Some(roll) => match roll {
            0..=499 => 0,
            500..=799 => 1,
            800..=949 => 2,
            _ => 3,
        },
        // Only reachable if all eight 16-bit samples are rejected (~0.8%^8).
        None => 0,
    };
    let mut asset_sample: Option<u8> = None;
    for byte in &random[4..] {
        if let Some(asset) = asset_roll(*byte) {
            asset_sample = Some(asset);
            break;
        }
    }
    let asset = asset_sample.unwrap_or(random[4] % ASSET_COUNT as u8);
    (asset, rarity)
}

/// Token metadata name, e.g. `SOL Rare #42` (Token-2022 metadata has no hard limit; keep it short).
pub fn card_name(asset_index: u8, rarity_index: u8, serial: u64) -> String {
    let symbol = asset(asset_index).map_or("?", |a| a.symbol);
    let rarity_name = rarity(rarity_index).map_or("?", |r| r.name);
    format!("{symbol} {rarity_name} #{serial}")
}

/// Metadata JSON URI for a template, e.g. `<base>/sol-rare.json`.
pub fn card_uri(base_uri: &str, asset_index: u8, rarity_index: u8) -> String {
    let symbol = asset(asset_index).map_or("unknown", |a| a.symbol);
    let rarity_name = rarity(rarity_index).map_or("unknown", |r| r.name);
    format!(
        "{}/{}-{}.json",
        base_uri.trim_end_matches('/'),
        symbol.to_ascii_lowercase(),
        rarity_name.to_ascii_lowercase()
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reward_rolls_cover_every_rarity_and_stay_in_range() {
        let mut seen = [false; RARITY_COUNT as usize];
        for i in 0..=u16::MAX {
            let mut bytes = [0u8; 32];
            bytes[..2].copy_from_slice(&i.to_le_bytes());
            bytes[2] = (i % 251) as u8;
            let (asset_index, rarity_index) = reward_template(&bytes);
            assert!(is_valid_template(asset_index, rarity_index));
            seen[rarity_index as usize] = true;
        }
        assert!(seen.iter().all(|s| *s));
    }

    #[test]
    fn rarity_and_asset_rolls_are_uniform_when_accepted() {
        let mut rarities = [0u32; 4];
        for value in 0..65_000u16 {
            let roll = rarity_roll(value).expect("values below 65,000 are accepted");
            let rarity = match roll {
                0..=499 => 0,
                500..=799 => 1,
                800..=949 => 2,
                _ => 3,
            };
            rarities[rarity as usize] += 1;
        }
        assert_eq!(rarities, [32_500, 19_500, 9_750, 3_250]);
        assert_eq!(rarity_roll(65_000), None);

        let mut assets = [0u32; 6];
        for value in 0..252u8 {
            let asset = asset_roll(value).expect("values below 252 are accepted");
            assets[usize::from(asset)] += 1;
        }
        assert_eq!(assets, [42; 6]);
        assert_eq!(asset_roll(252), None);
    }

    #[test]
    fn names_and_uris_follow_the_template() {
        assert_eq!(card_name(3, 2, 7), "BONK Epic #7");
        assert_eq!(
            card_uri("https://example.com/cards/", 0, 3),
            "https://example.com/cards/sol-legendary.json"
        );
    }

    #[test]
    fn starter_pack_is_three_valid_commons() {
        for slot in 0..3 {
            let (a, r) = starter_template(slot).unwrap();
            assert!(is_valid_template(a, r));
            assert_eq!(r, 0);
        }
        assert!(starter_template(3).is_none());
    }
}
