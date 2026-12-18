//! Reads MagicBlock Pricing Oracle feeds (`PriceUpdateV3` accounts on the ER).
//!
//! The account keeps Pyth's `PriceUpdateV2` field layout under its own discriminator. The
//! stored exponent is not trustworthy, which does not matter here: scoring uses the ratio of
//! two prices from the same feed, so the exponent cancels out.

use anchor_lang::prelude::*;

use super::assets::{ASSETS, ASSET_COUNT, ORACLE_PROGRAM_ID};

/// `sha256("account:PriceUpdateV3")[..8]`, verified against the live devnet feeds.
pub const PRICE_UPDATE_V3_DISCRIMINATOR: [u8; 8] = [234, 161, 14, 36, 172, 239, 15, 232];

#[derive(AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub enum VerificationLevel {
    Partial { num_signatures: u8 },
    Full,
}

#[derive(AnchorDeserialize, Clone, Copy, Debug)]
pub struct PriceFeedMessage {
    pub feed_id: [u8; 32],
    pub price: i64,
    pub conf: u64,
    pub exponent: i32,
    pub publish_time: i64,
    pub prev_publish_time: i64,
    pub ema_price: i64,
    pub ema_conf: u64,
}

/// Pyth receiver layout shared by the oracle's feed accounts.
#[derive(AnchorDeserialize, Clone, Copy, Debug)]
pub struct PriceUpdate {
    pub write_authority: Pubkey,
    pub verification_level: VerificationLevel,
    pub price_message: PriceFeedMessage,
    pub posted_slot: u64,
}

/// Decodes a feed account body (after the discriminator) and returns a trusted price, or
/// `None` when the data fails any check. Pure so it can be unit-tested with fixtures.
pub fn validated_price(
    key: &Pubkey,
    data: &[u8],
    now: i64,
    max_age: i64,
    skew: i64,
) -> Option<i64> {
    if data.len() < 8 || data[..8] != PRICE_UPDATE_V3_DISCRIMINATOR {
        return None;
    }
    let mut body = &data[8..];
    let update = PriceUpdate::deserialize(&mut body).ok()?;
    let message = update.price_message;
    if message.feed_id != key.to_bytes() || update.posted_slot == 0 || message.price <= 0 {
        return None;
    }
    let age = now.checked_sub(message.publish_time)?;
    if age > max_age || age < -skew {
        return None;
    }
    Some(message.price)
}

/// Reads all six feeds, which must be passed in [`ASSETS`] order. Fails if an account is
/// missing or substituted; returns 0 for a feed whose data is stale or invalid, which the
/// scoring treats as an unavailable price (a flat result).
pub fn read_prices(
    feeds: &[AccountInfo],
    now: i64,
    max_age: i64,
    skew: i64,
) -> Result<[i64; ASSET_COUNT]> {
    require!(
        feeds.len() >= ASSET_COUNT,
        crate::errors::ClashError::InvalidPriceFeeds
    );
    let mut prices = [0i64; ASSET_COUNT];
    for (index, (info, asset)) in feeds.iter().zip(ASSETS.iter()).enumerate() {
        require_keys_eq!(
            *info.key,
            asset.feed,
            crate::errors::ClashError::InvalidPriceFeeds
        );
        require_keys_eq!(
            *info.owner,
            ORACLE_PROGRAM_ID,
            crate::errors::ClashError::InvalidPriceFeeds
        );
        let data = info.try_borrow_data()?;
        prices[index] = validated_price(info.key, &data, now, max_age, skew).unwrap_or(0);
    }
    Ok(prices)
}

#[cfg(test)]
pub mod fixtures {
    //! Builds feed account bytes in the live layout, for unit and LiteSVM tests.
    use super::*;

    pub fn feed_data(key: &Pubkey, price: i64, publish_time: i64, posted_slot: u64) -> Vec<u8> {
        let mut data = PRICE_UPDATE_V3_DISCRIMINATOR.to_vec();
        data.extend_from_slice(&[7u8; 32]); // write authority
        data.push(1); // VerificationLevel::Full
        data.extend_from_slice(&key.to_bytes());
        data.extend_from_slice(&price.to_le_bytes());
        data.extend_from_slice(&0u64.to_le_bytes()); // conf
        data.extend_from_slice(&8i32.to_le_bytes()); // stored exponent (wrong on purpose)
        data.extend_from_slice(&publish_time.to_le_bytes());
        data.extend_from_slice(&(publish_time - 1).to_le_bytes());
        data.extend_from_slice(&price.to_le_bytes());
        data.extend_from_slice(&0u64.to_le_bytes());
        data.extend_from_slice(&posted_slot.to_le_bytes());
        data.resize(144, 0);
        data
    }
}

#[cfg(test)]
mod tests {
    use super::fixtures::feed_data;
    use super::*;

    const NOW: i64 = 1_800_000_000;

    #[test]
    fn accepts_a_fresh_canonical_feed() {
        let key = ASSETS[0].feed;
        let data = feed_data(&key, 5_591_981_349, NOW - 1, 42);
        assert_eq!(
            validated_price(&key, &data, NOW, 30, 10),
            Some(5_591_981_349)
        );
    }

    #[test]
    fn rejects_stale_future_zero_unposted_and_foreign_data() {
        let key = ASSETS[0].feed;
        let ok = |data: &[u8]| validated_price(&key, data, NOW, 30, 10);
        assert_eq!(ok(&feed_data(&key, 10, NOW - 31, 1)), None, "stale");
        assert_eq!(ok(&feed_data(&key, 10, NOW + 11, 1)), None, "future");
        assert_eq!(ok(&feed_data(&key, 0, NOW, 1)), None, "zero price");
        assert_eq!(ok(&feed_data(&key, 10, NOW, 0)), None, "never posted");
        assert_eq!(ok(&feed_data(&ASSETS[1].feed, 10, NOW, 1)), None, "feed id");
        let mut bad_disc = feed_data(&key, 10, NOW, 1);
        bad_disc[0] ^= 1;
        assert_eq!(ok(&bad_disc), None, "discriminator");
        assert_eq!(ok(&[1, 2, 3]), None, "short");
    }
}
