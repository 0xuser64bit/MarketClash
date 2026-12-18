//! Program-level smoke tests. They prove the compiled `.so` deploys, is executable, and
//! dispatches through Anchor, without any game instruction existing yet.
//!
//! Run with `anchor test` (builds the program first); `cargo test` alone needs a prior
//! `anchor build` because the binary is embedded with `include_bytes!`.

use {
    anchor_lang::{error::ErrorCode, prelude::Pubkey},
    litesvm::LiteSVM,
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
};

const PROGRAM_SO: &[u8] = include_bytes!(concat!(
    env!("CARGO_TARGET_TMPDIR"),
    "/../deploy/market_clash.so"
));

fn svm_with_program() -> (LiteSVM, Pubkey) {
    let program_id = market_clash::id();
    let mut svm = LiteSVM::new();
    svm.add_program(program_id, PROGRAM_SO)
        .expect("program binary should load");
    (svm, program_id)
}

#[test]
fn program_deploys_as_executable() {
    let (svm, program_id) = svm_with_program();

    let account = svm
        .get_account(&program_id)
        .expect("program account should exist");
    assert!(account.executable);
}

#[test]
fn unknown_instruction_is_rejected_by_anchor_dispatch() {
    let (mut svm, program_id) = svm_with_program();
    let payer = Keypair::new();
    svm.airdrop(&payer.pubkey(), 1_000_000_000).unwrap();

    // Eight bytes that match no instruction discriminator.
    let instruction = anchor_lang::solana_program::instruction::Instruction::new_with_bytes(
        program_id,
        &[0xff; 8],
        vec![],
    );
    let message = Message::new_with_blockhash(
        &[instruction],
        Some(&payer.pubkey()),
        &svm.latest_blockhash(),
    );
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(message), &[&payer]).unwrap();

    let failure = svm
        .send_transaction(tx)
        .expect_err("an unknown instruction must fail");
    let expected_code = ErrorCode::InstructionFallbackNotFound as u32;
    assert!(
        format!("{:?}", failure.err).contains(&format!("Custom({expected_code})")),
        "expected Anchor error {expected_code}, got {:?}",
        failure.err
    );
}
