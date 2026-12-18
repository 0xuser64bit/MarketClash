//! Config, profiles and starter-card minting.

mod common;

use anchor_lang::{error::ErrorCode, prelude::Pubkey, AccountDeserialize};
use anchor_spl::token_interface::{Mint, TokenAccount};
use common::*;
use market_clash::{
    constants::*,
    errors::ClashError,
    state::{Card, Config, Profile, ORIGIN_STARTER},
};

fn update_config_ix(
    admin: Pubkey,
    uri: Option<String>,
    validators: Option<Vec<Pubkey>>,
) -> anchor_lang::solana_program::instruction::Instruction {
    ix(
        market_clash::instruction::UpdateConfig {
            metadata_base_uri: uri,
            validators,
        },
        market_clash::accounts::UpdateConfig {
            admin,
            config: config_pda(),
        },
    )
}

#[test]
fn only_the_admin_initializes_config_once() {
    let mut svm = svm();
    let intruder = funded(&mut svm);
    expect_code(
        send(
            &mut svm,
            &[initialize_config_ix(intruder, BASE_URI, vec![])],
            &intruder,
        ),
        clash(ClashError::NotAdmin),
    );

    init_config(&mut svm);
    let config: Config = read(&svm, &config_pda());
    assert_eq!(config.admin, ADMIN);
    assert_eq!(config.metadata_base_uri, BASE_URI);
    assert!(config.allows_validator(&validator()));
    assert!(!config.allows_validator(&Pubkey::default()));

    // Replay: the config PDA already exists.
    svm.expire_blockhash();
    assert!(send(
        &mut svm,
        &[initialize_config_ix(ADMIN, "https://other.test", vec![])],
        &ADMIN
    )
    .is_err());
}

#[test]
fn config_rejects_oversized_inputs() {
    let mut svm = svm();
    svm.airdrop(&ADMIN, 10 * SOL).unwrap();
    let long_uri = "x".repeat(MAX_BASE_URI_LEN + 1);
    expect_code(
        send(
            &mut svm,
            &[initialize_config_ix(ADMIN, &long_uri, vec![])],
            &ADMIN,
        ),
        clash(ClashError::BaseUriTooLong),
    );
    let too_many = vec![Pubkey::new_unique(); MAX_VALIDATORS + 1];
    expect_code(
        send(
            &mut svm,
            &[initialize_config_ix(ADMIN, BASE_URI, too_many)],
            &ADMIN,
        ),
        clash(ClashError::TooManyValidators),
    );
}

#[test]
fn only_the_admin_updates_config() {
    let mut svm = svm();
    init_config(&mut svm);
    let intruder = funded(&mut svm);
    expect_code(
        send(
            &mut svm,
            &[update_config_ix(
                intruder,
                Some("https://evil.test".into()),
                None,
            )],
            &intruder,
        ),
        clash(ClashError::NotAdmin),
    );

    let new_validator = Pubkey::new_unique();
    send(
        &mut svm,
        &[update_config_ix(
            ADMIN,
            Some("https://cards.test".into()),
            Some(vec![new_validator]),
        )],
        &ADMIN,
    )
    .unwrap();
    let config: Config = read(&svm, &config_pda());
    assert_eq!(config.metadata_base_uri, "https://cards.test");
    assert!(config.allows_validator(&new_validator));
    assert!(!config.allows_validator(&validator()));
}

#[test]
fn starter_cards_are_real_token_2022_nfts() {
    let mut svm = svm();
    init_config(&mut svm);
    let owner = funded(&mut svm);
    send(&mut svm, &[create_profile_ix(owner)], &owner).unwrap();
    let profile: Profile = read(&svm, &profile_pda(&owner));
    assert_eq!(profile.authority, owner);
    assert_eq!(profile.rating, STARTING_RATING);

    let mint = claim_starter(&mut svm, &owner, 0).unwrap();

    let card: Card = read(&svm, &card_pda(&mint));
    assert_eq!((card.mint, card.asset, card.rarity), (mint, 0, 0));
    assert_eq!(
        (card.serial, card.origin, card.minted_by),
        (1, ORIGIN_STARTER, owner)
    );

    let mint_account = svm.get_account(&mint).unwrap();
    assert_eq!(mint_account.owner, token_program());
    let parsed = Mint::try_deserialize(&mut &mint_account.data[..]).unwrap();
    assert_eq!(parsed.supply, 1);
    assert_eq!(parsed.decimals, 0);
    assert!(
        parsed.mint_authority.is_none(),
        "mint authority must be revoked"
    );
    let data = String::from_utf8_lossy(&mint_account.data);
    assert!(data.contains("SOL Common #1"), "metadata name missing");
    assert!(data.contains(CARD_SYMBOL), "metadata symbol missing");
    assert!(
        data.contains(&format!("{BASE_URI}/sol-common.json")),
        "metadata uri missing"
    );

    let token: TokenAccount = read(&svm, &ata(&owner, &mint));
    assert_eq!((token.owner, token.mint, token.amount), (owner, mint, 1));

    let profile: Profile = read(&svm, &profile_pda(&owner));
    assert_eq!((profile.starter_claimed, profile.cards_minted), (0b001, 1));
}

#[test]
fn each_starter_slot_is_claimed_once() {
    let mut svm = svm();
    init_config(&mut svm);
    let owner = funded(&mut svm);
    send(&mut svm, &[create_profile_ix(owner)], &owner).unwrap();
    for slot in 0..STARTER_CARDS {
        claim_starter(&mut svm, &owner, slot).unwrap();
    }
    expect_code(
        claim_starter(&mut svm, &owner, 1).map(|_| ()),
        clash(ClashError::StarterAlreadyClaimed),
    );
    expect_code(
        claim_starter(&mut svm, &owner, STARTER_CARDS).map(|_| ()),
        clash(ClashError::InvalidStarterSlot),
    );
    let config: Config = read(&svm, &config_pda());
    assert_eq!(config.cards_minted, u64::from(STARTER_CARDS));
}

#[test]
fn starter_claims_need_the_owners_profile_and_signature() {
    let mut svm = svm();
    init_config(&mut svm);
    let victim = funded(&mut svm);
    let thief = funded(&mut svm);
    send(&mut svm, &[create_profile_ix(victim)], &victim).unwrap();
    send(&mut svm, &[create_profile_ix(thief)], &thief).unwrap();

    // Thief signs but points at the victim's profile.
    expect_code(
        send(
            &mut svm,
            &[claim_starter_ix(
                thief,
                profile_pda(&victim),
                Pubkey::new_unique(),
                0,
            )],
            &thief,
        ),
        anchor(ErrorCode::ConstraintSeeds),
    );

    // Victim's key listed without a signature.
    let mut instruction = claim_starter_ix(victim, profile_pda(&victim), Pubkey::new_unique(), 0);
    instruction.accounts[0].is_signer = false;
    expect_code(
        send(&mut svm, &[instruction], &thief),
        anchor(ErrorCode::AccountNotSigner),
    );

    // No profile yet.
    let stranger = funded(&mut svm);
    expect_code(
        claim_starter(&mut svm, &stranger, 0).map(|_| ()),
        anchor(ErrorCode::AccountNotInitialized),
    );
}
