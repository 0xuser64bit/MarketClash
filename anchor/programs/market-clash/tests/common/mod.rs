//! Shared LiteSVM harness for the integration tests.
//!
//! Signature verification is off so tests can act as fixed keys the program trusts (the
//! admin wallet, the VRF identity) and as fresh wallets without managing keypairs. The
//! program's own checks (signer flags, owners, seeds) still run on every instruction.

#![allow(dead_code)]

use anchor_lang::{
    prelude::{AccountMeta, Clock, Pubkey},
    solana_program::instruction::Instruction,
    AccountDeserialize, AccountSerialize, InstructionData, ToAccountMetas,
};
use litesvm::LiteSVM;
use market_clash::{
    constants::*,
    game::assets::{ASSETS, ASSET_COUNT, ORACLE_PROGRAM_ID},
    instructions::CreateMatchArgs,
    state::{commitment_hash, Match, MatchStatus},
};
use solana_account::Account;
use solana_keypair::Keypair;
use solana_message::{Message, VersionedMessage};
use solana_signer::Signer;
use solana_transaction::versioned::VersionedTransaction;

pub const PROGRAM_SO: &[u8] = include_bytes!(concat!(
    env!("CARGO_TARGET_TMPDIR"),
    "/../litesvm/market_clash.so"
));

pub const NOW: i64 = 1_800_000_000;
pub const SOL: u64 = 1_000_000_000;
pub const BASE_URI: &str = "https://marketclash.test/cards";
pub const STAKE: u64 = 100_000_000;
/// SOL at $55.90 with the feed's -8 exponent.
pub const BASE_PRICE: i64 = 5_590_000_000;

pub fn token_program() -> Pubkey {
    anchor_spl::token_2022::ID
}

pub fn ata_program() -> Pubkey {
    anchor_spl::associated_token::ID
}

pub fn validator() -> Pubkey {
    // MagicBlock devnet-us ER identity.
    anchor_lang::prelude::pubkey!("MUS3hc9TCw4cGC12vHNoYcCGzJG1txjgQLZWVoeNHNd")
}

pub fn vrf_identity() -> Pubkey {
    let (bytes, _) =
        ephemeral_rollups_sdk::vrf::consts::scoped_vrf_identity_const(&market_clash::ID);
    Pubkey::new_from_array(bytes)
}

/// Anchor's offset for program-defined errors.
pub fn clash(error: market_clash::errors::ClashError) -> u32 {
    anchor_lang::error::ERROR_CODE_OFFSET + error as u32
}

pub fn anchor(error: anchor_lang::error::ErrorCode) -> u32 {
    error as u32
}

pub fn svm() -> LiteSVM {
    let mut svm = LiteSVM::new()
        .with_sigverify(false)
        .with_transaction_history(0);
    svm.add_program(market_clash::ID, PROGRAM_SO)
        .expect("program binary should load");
    set_clock(&mut svm, NOW);
    svm
}

pub fn set_clock(svm: &mut LiteSVM, unix_timestamp: i64) {
    let mut clock: Clock = svm.get_sysvar();
    clock.unix_timestamp = unix_timestamp;
    clock.slot = clock.slot.max(1);
    svm.set_sysvar(&clock);
}

pub fn now(svm: &LiteSVM) -> i64 {
    svm.get_sysvar::<Clock>().unix_timestamp
}

pub fn funded(svm: &mut LiteSVM) -> Pubkey {
    let key = Pubkey::new_unique();
    svm.airdrop(&key, 10 * SOL).expect("airdrop");
    key
}

/// Sends `ixs` with `payer` paying; every account flagged as signer is treated as signed.
pub fn send(svm: &mut LiteSVM, ixs: &[Instruction], payer: &Pubkey) -> Result<(), String> {
    let message = Message::new_with_blockhash(ixs, Some(payer), &svm.latest_blockhash());
    let dummy = Keypair::new().sign_message(b"sigverify is off");
    let signatures = vec![dummy; usize::from(message.header.num_required_signatures)];
    let tx = VersionedTransaction {
        signatures,
        message: VersionedMessage::Legacy(message),
    };
    svm.send_transaction(tx)
        .map(|_| ())
        .map_err(|failure| format!("{:?}\n{}", failure.err, failure.meta.logs.join("\n")))
}

pub fn expect_code(result: Result<(), String>, code: u32) {
    let error = result.expect_err("transaction should fail");
    assert!(
        error.contains(&format!("Custom({code})")),
        "expected custom error {code}, got:\n{error}"
    );
}

pub fn ix(data: impl InstructionData, accounts: impl ToAccountMetas) -> Instruction {
    Instruction {
        program_id: market_clash::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    }
}

pub fn pda(seeds: &[&[u8]]) -> Pubkey {
    Pubkey::find_program_address(seeds, &market_clash::ID).0
}

pub fn config_pda() -> Pubkey {
    pda(&[CONFIG_SEED])
}

pub fn profile_pda(owner: &Pubkey) -> Pubkey {
    pda(&[PROFILE_SEED, owner.as_ref()])
}

pub fn card_pda(mint: &Pubkey) -> Pubkey {
    pda(&[CARD_SEED, mint.as_ref()])
}

pub fn mint_authority_pda() -> Pubkey {
    pda(&[MINT_AUTHORITY_SEED])
}

pub fn match_pda(creator: &Pubkey, nonce: u64) -> Pubkey {
    pda(&[MATCH_SEED, creator.as_ref(), &nonce.to_le_bytes()])
}

pub fn vault_pda(match_key: &Pubkey) -> Pubkey {
    pda(&[VAULT_SEED, match_key.as_ref()])
}

pub fn ata(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), token_program().as_ref(), mint.as_ref()],
        &ata_program(),
    )
    .0
}

pub fn read<T: AccountDeserialize>(svm: &LiteSVM, key: &Pubkey) -> T {
    let account = svm.get_account(key).expect("account should exist");
    T::try_deserialize(&mut &account.data[..]).expect("account should deserialize")
}

pub fn balance(svm: &LiteSVM, key: &Pubkey) -> u64 {
    svm.get_balance(key).unwrap_or(0)
}

/// Overwrites a match in place, standing in for state the ER (delegation, VRF) produces.
pub fn write_match(svm: &mut LiteSVM, key: &Pubkey, game: &Match) {
    let mut account = svm.get_account(key).expect("match should exist");
    let mut data = Vec::with_capacity(account.data.len());
    game.try_serialize(&mut data).expect("serialize match");
    data.resize(account.data.len(), 0);
    account.data = data;
    svm.set_account(*key, account).expect("set match");
}

pub fn initialize_config_ix(admin: Pubkey, uri: &str, validators: Vec<Pubkey>) -> Instruction {
    ix(
        market_clash::instruction::InitializeConfig {
            metadata_base_uri: uri.to_string(),
            validators,
        },
        market_clash::accounts::InitializeConfig {
            admin,
            config: config_pda(),
            system_program: anchor_lang::system_program::ID,
        },
    )
}

pub fn init_config(svm: &mut LiteSVM) {
    svm.airdrop(&ADMIN, 10 * SOL).expect("airdrop admin");
    send(
        svm,
        &[initialize_config_ix(ADMIN, BASE_URI, vec![validator()])],
        &ADMIN,
    )
    .expect("initialize config");
}

pub fn create_profile_ix(authority: Pubkey) -> Instruction {
    ix(
        market_clash::instruction::CreateProfile {},
        market_clash::accounts::CreateProfile {
            authority,
            profile: profile_pda(&authority),
            system_program: anchor_lang::system_program::ID,
        },
    )
}

pub fn claim_starter_ix(authority: Pubkey, profile: Pubkey, mint: Pubkey, slot: u8) -> Instruction {
    ix(
        market_clash::instruction::ClaimStarterCard { slot },
        market_clash::accounts::ClaimStarterCard {
            authority,
            profile,
            config: config_pda(),
            mint_authority: mint_authority_pda(),
            mint,
            token_account: ata(&authority, &mint),
            card: card_pda(&mint),
            token_program: token_program(),
            associated_token_program: ata_program(),
            system_program: anchor_lang::system_program::ID,
        },
    )
}

pub fn claim_starter(svm: &mut LiteSVM, owner: &Pubkey, slot: u8) -> Result<Pubkey, String> {
    let mint = Pubkey::new_unique();
    send(
        svm,
        &[claim_starter_ix(*owner, profile_pda(owner), mint, slot)],
        owner,
    )?;
    Ok(mint)
}

pub struct Player {
    pub wallet: Pubkey,
    pub session: Pubkey,
    pub cards: [Pubkey; LOADOUT_SIZE],
}

impl Player {
    pub fn loadout(&self) -> Vec<AccountMeta> {
        loadout_metas(&self.wallet, &self.cards)
    }
}

/// A funded wallet with a profile and the three starter cards.
pub fn player(svm: &mut LiteSVM) -> Player {
    let wallet = funded(svm);
    send(svm, &[create_profile_ix(wallet)], &wallet).expect("create profile");
    let mut cards = [Pubkey::default(); LOADOUT_SIZE];
    for (slot, card) in cards.iter_mut().enumerate() {
        *card = claim_starter(svm, &wallet, slot as u8).expect("claim starter");
    }
    Player {
        wallet,
        session: Pubkey::new_unique(),
        cards,
    }
}

pub fn loadout_metas(owner: &Pubkey, mints: &[Pubkey]) -> Vec<AccountMeta> {
    mints
        .iter()
        .flat_map(|mint| {
            [
                AccountMeta::new_readonly(card_pda(mint), false),
                AccountMeta::new_readonly(ata(owner, mint), false),
            ]
        })
        .collect()
}

pub fn match_args(nonce: u64, stake: u64, session_key: Pubkey) -> CreateMatchArgs {
    CreateMatchArgs {
        nonce,
        window_secs: 20,
        stake_lamports: stake,
        invited: Pubkey::default(),
        validator: validator(),
        session_key,
    }
}

pub fn create_match_ix(
    creator: Pubkey,
    args: CreateMatchArgs,
    loadout: Vec<AccountMeta>,
) -> Instruction {
    let match_account = match_pda(&creator, args.nonce);
    let mut instruction = ix(
        market_clash::instruction::CreateMatch { args },
        market_clash::accounts::CreateMatch {
            creator,
            profile: profile_pda(&creator),
            config: config_pda(),
            match_account,
            vault: vault_pda(&match_account),
            system_program: anchor_lang::system_program::ID,
        },
    );
    instruction.accounts.extend(loadout);
    instruction
}

pub fn join_match_ix(
    opponent: Pubkey,
    match_account: Pubkey,
    match_id: u64,
    session_key: Pubkey,
    loadout: Vec<AccountMeta>,
) -> Instruction {
    let mut instruction = ix(
        market_clash::instruction::JoinMatch {
            match_id,
            session_key,
        },
        market_clash::accounts::JoinMatch {
            opponent,
            profile: profile_pda(&opponent),
            match_account,
            vault: vault_pda(&match_account),
            system_program: anchor_lang::system_program::ID,
        },
    );
    instruction.accounts.extend(loadout);
    instruction
}

/// Joins `match_account` with the match id currently stored in it.
pub fn join(
    svm: &mut LiteSVM,
    opponent: Pubkey,
    match_account: Pubkey,
    session_key: Pubkey,
    loadout: Vec<AccountMeta>,
) -> Result<(), String> {
    let match_id = read::<Match>(svm, &match_account).match_id;
    send(
        svm,
        &[join_match_ix(
            opponent,
            match_account,
            match_id,
            session_key,
            loadout,
        )],
        &opponent,
    )
}

/// Creates and joins a match between two fresh players; returns them and the match key.
pub fn ready_match(svm: &mut LiteSVM, stake: u64) -> (Player, Player, Pubkey) {
    let one = player(svm);
    let two = player(svm);
    let args = match_args(7, stake, one.session);
    send(
        svm,
        &[create_match_ix(one.wallet, args, one.loadout())],
        &one.wallet,
    )
    .expect("create match");
    let key = match_pda(&one.wallet, 7);
    join(svm, two.wallet, key, two.session, two.loadout()).expect("join match");
    (one, two, key)
}

pub fn seed_callback_ix(
    signer: Pubkey,
    match_account: Pubkey,
    randomness: [u8; 32],
    nonce: u64,
) -> Instruction {
    ix(
        market_clash::instruction::SeedCallback { randomness, nonce },
        market_clash::accounts::SeedCallback {
            vrf_program_identity: signer,
            match_account,
        },
    )
}

/// Puts a ready match into `AwaitingSeed` (as `request_seed` on the ER would) and delivers
/// the VRF callback, leaving round one open for commits.
pub fn start_match(svm: &mut LiteSVM, key: &Pubkey) {
    let mut game: Match = read(svm, key);
    game.status = MatchStatus::AwaitingSeed;
    game.vrf_nonce = 1;
    game.vrf_requested_at = now(svm);
    write_match(svm, key, &game);
    let identity = vrf_identity();
    svm.airdrop(&identity, SOL).expect("airdrop identity");
    send(
        svm,
        &[seed_callback_ix(identity, *key, [42; 32], 1)],
        &identity,
    )
    .expect("seed callback");
}

/// Writes all six oracle feeds with `prices`, published at the current clock.
pub fn set_feeds(svm: &mut LiteSVM, prices: [i64; ASSET_COUNT]) {
    let published = now(svm);
    set_feeds_at(svm, prices, published, ORACLE_PROGRAM_ID);
}

/// Writes all six feeds with an explicit publish time and account owner.
pub fn set_feeds_at(svm: &mut LiteSVM, prices: [i64; ASSET_COUNT], published: i64, owner: Pubkey) {
    for (asset, price) in ASSETS.iter().zip(prices) {
        let data = feed_data(&asset.feed, price, published, 1);
        let lamports = svm.minimum_balance_for_rent_exemption(data.len());
        svm.set_account(
            asset.feed,
            Account {
                lamports,
                data,
                owner,
                executable: false,
                rent_epoch: 0,
            },
        )
        .expect("set feed");
    }
}

/// Live `PriceUpdateV3` layout (see `game::oracle`).
pub fn feed_data(key: &Pubkey, price: i64, publish_time: i64, posted_slot: u64) -> Vec<u8> {
    let mut data = market_clash::game::oracle::PRICE_UPDATE_V3_DISCRIMINATOR.to_vec();
    data.extend_from_slice(&[7u8; 32]);
    data.push(1);
    data.extend_from_slice(key.as_ref());
    data.extend_from_slice(&price.to_le_bytes());
    data.extend_from_slice(&0u64.to_le_bytes());
    data.extend_from_slice(&8i32.to_le_bytes());
    data.extend_from_slice(&publish_time.to_le_bytes());
    data.extend_from_slice(&(publish_time - 1).to_le_bytes());
    data.extend_from_slice(&price.to_le_bytes());
    data.extend_from_slice(&0u64.to_le_bytes());
    data.extend_from_slice(&posted_slot.to_le_bytes());
    data.resize(144, 0);
    data
}

pub fn feed_metas() -> Vec<AccountMeta> {
    ASSETS
        .iter()
        .map(|asset| AccountMeta::new_readonly(asset.feed, false))
        .collect()
}

pub fn flat_prices() -> [i64; ASSET_COUNT] {
    [BASE_PRICE; ASSET_COUNT]
}

/// Every asset one percent higher than [`flat_prices`].
pub fn rallied_prices() -> [i64; ASSET_COUNT] {
    [BASE_PRICE + BASE_PRICE / 100; ASSET_COUNT]
}

pub fn salt(seat: usize, round: u8) -> [u8; 32] {
    [seat as u8 * 16 + round + 1; 32]
}

pub fn commit_ix(
    signer: Pubkey,
    match_account: Pubkey,
    round: u8,
    commitment: [u8; 32],
) -> Instruction {
    let mut instruction = ix(
        market_clash::instruction::CommitMove { round, commitment },
        market_clash::accounts::PlayMove {
            signer,
            match_account,
        },
    );
    instruction.accounts.extend(feed_metas());
    instruction
}

pub fn reveal_ix(
    signer: Pubkey,
    match_account: Pubkey,
    round: u8,
    card: u8,
    direction: u8,
    salt: [u8; 32],
) -> Instruction {
    let mut instruction = ix(
        market_clash::instruction::RevealMove {
            round,
            card,
            direction,
            salt,
        },
        market_clash::accounts::PlayMove {
            signer,
            match_account,
        },
    );
    instruction.accounts.extend(feed_metas());
    instruction
}

pub fn advance_ix(signer: Pubkey, match_account: Pubkey, with_feeds: bool) -> Instruction {
    let mut instruction = ix(
        market_clash::instruction::Advance {},
        market_clash::accounts::Advance {
            signer,
            match_account,
        },
    );
    if with_feeds {
        instruction.accounts.extend(feed_metas());
    }
    instruction
}

pub fn commitment(key: &Pubkey, round: u8, seat: usize, card: u8, direction: u8) -> [u8; 32] {
    commitment_hash(key, round, seat as u8, card, direction, &salt(seat, round))
}

/// Plays one full round: both seats commit at the current clock with flat prices, the
/// window closes on a one-percent rally, then both reveal. Seat 0 acts through its session
/// key, seat 1 through its wallet. `moves[seat] = (card, direction)`.
pub fn play_round(
    svm: &mut LiteSVM,
    key: &Pubkey,
    actors: [Pubkey; 2],
    round: u8,
    moves: [(u8, u8); 2],
) {
    set_feeds(svm, flat_prices());
    for seat in 0..2 {
        let (card, direction) = moves[seat];
        let hash = commitment(key, round, seat, card, direction);
        send(
            svm,
            &[commit_ix(actors[seat], *key, round, hash)],
            &actors[seat],
        )
        .expect("commit move");
    }
    let game: Match = read(svm, key);
    set_clock(svm, game.window_end);
    set_feeds(svm, rallied_prices());
    for seat in 0..2 {
        let (card, direction) = moves[seat];
        send(
            svm,
            &[reveal_ix(
                actors[seat],
                *key,
                round,
                card,
                direction,
                salt(seat, round),
            )],
            &actors[seat],
        )
        .expect("reveal move");
    }
}

pub fn settle_ix(caller: Pubkey, game: &Match, match_account: Pubkey) -> Instruction {
    ix(
        market_clash::instruction::SettleMatch {},
        market_clash::accounts::SettleMatch {
            caller,
            match_account,
            vault: vault_pda(&match_account),
            player_one: game.players[0],
            player_two: game.players[1],
            profile_one: profile_pda(&game.players[0]),
            profile_two: profile_pda(&game.players[1]),
            system_program: anchor_lang::system_program::ID,
        },
    )
}

pub fn claim_reward_ix(winner: Pubkey, match_account: Pubkey, mint: Pubkey) -> Instruction {
    ix(
        market_clash::instruction::ClaimReward {},
        market_clash::accounts::ClaimReward {
            winner,
            match_account,
            profile: profile_pda(&winner),
            config: config_pda(),
            mint_authority: mint_authority_pda(),
            mint,
            token_account: ata(&winner, &mint),
            card: card_pda(&mint),
            token_program: token_program(),
            associated_token_program: ata_program(),
            system_program: anchor_lang::system_program::ID,
        },
    )
}

pub fn rotate_ix(player: Pubkey, match_account: Pubkey, new_key: Pubkey) -> Instruction {
    ix(
        market_clash::instruction::RotateSessionKey { new_key },
        market_clash::accounts::RotateSessionKey {
            player,
            match_account,
        },
    )
}
