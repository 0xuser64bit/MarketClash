//! Pure game rules. Nothing here touches accounts except `oracle::read_prices`, so the
//! rules are unit-tested directly with `cargo test`.

pub mod assets;
pub mod cards;
pub mod oracle;
pub mod scoring;
