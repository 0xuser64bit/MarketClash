//! Match lobby on the base layer: create, join, cancel and the delegation entry point.

mod common;

use anchor_lang::{
    error::ErrorCode,
    prelude::{AccountMeta, Pubkey},
    solana_program::instruction::Instruction,
    AccountSerialize,
};
use common::*;
use ephemeral_rollups_sdk::pda::{
    DELEGATE_BUFFER_TAG, DELEGATION_METADATA_TAG, DELEGATION_RECORD_TAG,
};
use market_clash::{
    errors::ClashError,
    state::{Card, Match, MatchStatus, NO_WINNER},
};
use solana_account::Account;

fn cancel_ix(creator: Pubkey, match_account: Pubkey) -> Instruction {
    ix(
        market_clash::instruction::CancelMatch {},
        market_clash::accounts::CancelMatch {
            creator,
            match_account,
            vault: vault_pda(&match_account),
            system_program: anchor_lang::system_program::ID,
        },
    )
}

fn delegate_ix(payer: Pubkey, creator: Pubkey, nonce: u64) -> Instruction {
    let match_account = match_pda(&creator, nonce);
    let delegation = ephemeral_rollups_sdk::id();
    let derive = |tag: &[u8], program: &Pubkey| {
        Pubkey::find_program_address(&[tag, match_account.as_ref()], program).0
    };
    ix(
        market_clash::instruction::DelegateMatch { nonce },
        market_clash::accounts::DelegateMatch {
            payer,
            buffer_match_account: derive(DELEGATE_BUFFER_TAG, &market_clash::ID),
            delegation_record_match_account: derive(DELEGATION_RECORD_TAG, &delegation),
            delegation_metadata_match_account: derive(DELEGATION_METADATA_TAG, &delegation),
            match_account,
            creator,
            owner_program: market_clash::ID,
            delegation_program: delegation,
            system_program: anchor_lang::system_program::ID,
        },
    )
}

fn setup() -> (litesvm::LiteSVM, Player, Player) {
    let mut svm = svm();
    init_config(&mut svm);
    let one = player(&mut svm);
    let two = player(&mut svm);
    (svm, one, two)
}

#[test]
fn create_and_join_lock_cards_and_stakes() {
    let (mut svm, one, two) = setup();
    let key = match_pda(&one.wallet, 7);
    let vault = vault_pda(&key);

    send(
        &mut svm,
        &[create_match_ix(
            one.wallet,
            match_args(7, STAKE, one.session),
            one.loadout(),
        )],
        &one.wallet,
    )
    .unwrap();
    let game: Match = read(&svm, &key);
    assert_eq!(game.status, MatchStatus::Open);
    assert_eq!(game.players, [one.wallet, Pubkey::default()]);
    assert_eq!(game.session_keys[0], one.session);
    assert_eq!(game.loadouts[0][2].mint, one.cards[2]);
    assert_eq!(game.loadouts[0][2].asset, 2);
    assert_eq!(game.winner, NO_WINNER);
    assert_eq!(balance(&svm, &vault), STAKE);

    join(&mut svm, two.wallet, key, two.session, two.loadout()).unwrap();
    let game: Match = read(&svm, &key);
    assert_eq!(game.status, MatchStatus::Ready);
    assert_eq!(game.players, [one.wallet, two.wallet]);
    assert_eq!(game.session_keys, [one.session, two.session]);
    assert_eq!(game.delegated_at, NOW);
    assert_eq!(balance(&svm, &vault), 2 * STAKE);

    // Replay: a full match cannot be joined again.
    let three = player(&mut svm);
    expect_code(
        join(&mut svm, three.wallet, key, three.session, three.loadout()),
        clash(ClashError::InvalidMatchState),
    );
}

#[test]
fn create_validates_its_arguments() {
    let (mut svm, one, _) = setup();
    type Mutation = fn(&mut market_clash::instructions::CreateMatchArgs);
    let cases: [(Mutation, ClashError); 6] = [
        (|a| a.window_secs = 9, ClashError::InvalidWindow),
        (|a| a.window_secs = 61, ClashError::InvalidWindow),
        (|a| a.stake_lamports = 5_000, ClashError::InvalidStake),
        (|a| a.stake_lamports = 2 * SOL, ClashError::InvalidStake),
        (
            |a| a.validator = Pubkey::new_unique(),
            ClashError::ValidatorNotAllowed,
        ),
        (
            |a| a.session_key = Pubkey::default(),
            ClashError::InvalidSessionKey,
        ),
    ];
    for (nonce, (mutate, error)) in cases.into_iter().enumerate() {
        let mut args = match_args(nonce as u64, STAKE, one.session);
        mutate(&mut args);
        expect_code(
            send(
                &mut svm,
                &[create_match_ix(one.wallet, args, one.loadout())],
                &one.wallet,
            ),
            clash(error),
        );
    }
    let mut args = match_args(50, 0, one.wallet);
    expect_code(
        send(
            &mut svm,
            &[create_match_ix(one.wallet, args, one.loadout())],
            &one.wallet,
        ),
        clash(ClashError::InvalidSessionKey),
    );
    args.session_key = one.session;
    args.invited = one.wallet;
    expect_code(
        send(
            &mut svm,
            &[create_match_ix(one.wallet, args, one.loadout())],
            &one.wallet,
        ),
        clash(ClashError::CannotJoinOwnMatch),
    );
}

#[test]
fn loadouts_must_be_three_distinct_owned_cards() {
    let (mut svm, one, two) = setup();
    let attempt = |svm: &mut litesvm::LiteSVM, nonce: u64, loadout: Vec<AccountMeta>| {
        send(
            svm,
            &[create_match_ix(
                one.wallet,
                match_args(nonce, 0, one.session),
                loadout,
            )],
            &one.wallet,
        )
    };

    // Someone else's cards.
    expect_code(
        attempt(&mut svm, 1, loadout_metas(&two.wallet, &two.cards)),
        clash(ClashError::CardNotOwned),
    );
    // Own card PDA paired with another wallet's token account for the same slot.
    let mut mixed = one.loadout();
    mixed[1] = AccountMeta::new_readonly(ata(&two.wallet, &two.cards[0]), false);
    expect_code(attempt(&mut svm, 2, mixed), clash(ClashError::CardNotOwned));
    // The same card twice.
    let duplicate = loadout_metas(&one.wallet, &[one.cards[0], one.cards[0], one.cards[1]]);
    expect_code(
        attempt(&mut svm, 3, duplicate),
        clash(ClashError::InvalidLoadout),
    );
    // Too few cards.
    expect_code(
        attempt(&mut svm, 4, loadout_metas(&one.wallet, &one.cards[..2])),
        clash(ClashError::InvalidLoadout),
    );

    // A forged card: valid Card data at an address that is not the card PDA.
    let genuine: Card = read(&svm, &card_pda(&one.cards[0]));
    let forged_card = Card {
        rarity: 3,
        ..genuine
    };
    let mut data = Vec::new();
    forged_card.try_serialize(&mut data).unwrap();
    let forged = Pubkey::new_unique();
    svm.set_account(
        forged,
        Account {
            lamports: SOL,
            data: data.clone(),
            owner: market_clash::ID,
            executable: false,
            rent_epoch: 0,
        },
    )
    .unwrap();
    let mut spoofed = one.loadout();
    spoofed[0] = AccountMeta::new_readonly(forged, false);
    expect_code(
        attempt(&mut svm, 5, spoofed),
        clash(ClashError::InvalidLoadout),
    );

    // The same bytes under another program's ownership.
    svm.set_account(
        forged,
        Account {
            lamports: SOL,
            data,
            owner: Pubkey::new_unique(),
            executable: false,
            rent_epoch: 0,
        },
    )
    .unwrap();
    let mut foreign = one.loadout();
    foreign[0] = AccountMeta::new_readonly(forged, false);
    expect_code(
        attempt(&mut svm, 6, foreign),
        clash(ClashError::InvalidLoadout),
    );
}

#[test]
fn join_enforces_invites_and_distinct_keys() {
    let (mut svm, one, two) = setup();
    let mut args = match_args(7, 0, one.session);
    args.invited = Pubkey::new_unique();
    send(
        &mut svm,
        &[create_match_ix(one.wallet, args, one.loadout())],
        &one.wallet,
    )
    .unwrap();
    let key = match_pda(&one.wallet, 7);
    expect_code(
        join(&mut svm, two.wallet, key, two.session, two.loadout()),
        clash(ClashError::NotInvited),
    );

    send(
        &mut svm,
        &[create_match_ix(
            one.wallet,
            match_args(8, 0, one.session),
            one.loadout(),
        )],
        &one.wallet,
    )
    .unwrap();
    let open = match_pda(&one.wallet, 8);
    expect_code(
        join(
            &mut svm,
            one.wallet,
            open,
            Pubkey::new_unique(),
            one.loadout(),
        ),
        clash(ClashError::CannotJoinOwnMatch),
    );
    for session in [one.session, one.wallet, two.wallet, Pubkey::default()] {
        expect_code(
            join(&mut svm, two.wallet, open, session, two.loadout()),
            clash(ClashError::InvalidSessionKey),
        );
    }
    expect_code(
        join(
            &mut svm,
            two.wallet,
            open,
            two.session,
            loadout_metas(&one.wallet, &one.cards),
        ),
        clash(ClashError::CardNotOwned),
    );
    join(&mut svm, two.wallet, open, two.session, two.loadout()).unwrap();
}

#[test]
fn only_the_creator_cancels_an_open_match_and_gets_the_stake_back() {
    let (mut svm, one, two) = setup();
    send(
        &mut svm,
        &[create_match_ix(
            one.wallet,
            match_args(7, STAKE, one.session),
            one.loadout(),
        )],
        &one.wallet,
    )
    .unwrap();
    let key = match_pda(&one.wallet, 7);

    expect_code(
        send(&mut svm, &[cancel_ix(two.wallet, key)], &two.wallet),
        anchor(ErrorCode::ConstraintSeeds),
    );

    let before = balance(&svm, &one.wallet);
    send(&mut svm, &[cancel_ix(one.wallet, key)], &one.wallet).unwrap();
    assert!(svm.get_account(&key).is_none_or(|a| a.lamports == 0));
    assert_eq!(balance(&svm, &vault_pda(&key)), 0);
    assert!(balance(&svm, &one.wallet) > before + STAKE - 10_000);

    // A joined match can no longer be cancelled.
    send(
        &mut svm,
        &[create_match_ix(
            one.wallet,
            match_args(9, STAKE, one.session),
            one.loadout(),
        )],
        &one.wallet,
    )
    .unwrap();
    let joined = match_pda(&one.wallet, 9);
    join(&mut svm, two.wallet, joined, two.session, two.loadout()).unwrap();
    expect_code(
        send(&mut svm, &[cancel_ix(one.wallet, joined)], &one.wallet),
        clash(ClashError::InvalidMatchState),
    );
}

#[test]
fn delegation_requires_a_ready_match_and_a_player() {
    let (mut svm, one, two) = setup();
    send(
        &mut svm,
        &[create_match_ix(
            one.wallet,
            match_args(7, 0, one.session),
            one.loadout(),
        )],
        &one.wallet,
    )
    .unwrap();
    expect_code(
        send(
            &mut svm,
            &[delegate_ix(one.wallet, one.wallet, 7)],
            &one.wallet,
        ),
        clash(ClashError::InvalidMatchState),
    );

    let key = match_pda(&one.wallet, 7);
    join(&mut svm, two.wallet, key, two.session, two.loadout()).unwrap();
    let outsider = funded(&mut svm);
    expect_code(
        send(&mut svm, &[delegate_ix(outsider, one.wallet, 7)], &outsider),
        clash(ClashError::NotAPlayer),
    );
    // Session keys cannot move the match either.
    svm.airdrop(&one.session, SOL).unwrap();
    expect_code(
        send(
            &mut svm,
            &[delegate_ix(one.session, one.wallet, 7)],
            &one.session,
        ),
        clash(ClashError::NotAPlayer),
    );
    // A creator that does not match the match PDA's seeds.
    let mut mismatched = delegate_ix(two.wallet, one.wallet, 7);
    mismatched.accounts[5] = AccountMeta::new_readonly(two.wallet, false);
    expect_code(
        send(&mut svm, &[mismatched], &two.wallet),
        anchor(ErrorCode::ConstraintSeeds),
    );
}

#[test]
fn a_join_is_bound_to_the_match_it_saw() {
    let (mut svm, one, two) = setup();
    send(
        &mut svm,
        &[create_match_ix(
            one.wallet,
            match_args(7, STAKE, one.session),
            one.loadout(),
        )],
        &one.wallet,
    )
    .unwrap();
    let key = match_pda(&one.wallet, 7);
    let seen: Match = read(&svm, &key);

    // The creator swaps in a 10x stake at the same address before the join lands.
    send(&mut svm, &[cancel_ix(one.wallet, key)], &one.wallet).unwrap();
    send(
        &mut svm,
        &[create_match_ix(
            one.wallet,
            match_args(7, 10 * STAKE, one.session),
            one.loadout(),
        )],
        &one.wallet,
    )
    .unwrap();
    let before = balance(&svm, &two.wallet);
    expect_code(
        send(
            &mut svm,
            &[join_match_ix(
                two.wallet,
                key,
                seen.match_id,
                two.session,
                two.loadout(),
            )],
            &two.wallet,
        ),
        clash(ClashError::MatchChanged),
    );
    // Only the transaction fee was spent; no stake moved.
    assert!(balance(&svm, &two.wallet) + 10_000 >= before);
}
