use anchor_lang::prelude::*;

#[error_code]
pub enum ClashError {
    #[msg("Only the configured admin may do this")]
    NotAdmin,
    #[msg("Metadata base URI is too long")]
    BaseUriTooLong,
    #[msg("Too many validators")]
    TooManyValidators,
    #[msg("This starter card was already claimed")]
    StarterAlreadyClaimed,
    #[msg("Invalid starter slot")]
    InvalidStarterSlot,
    #[msg("Loadout must contain exactly three distinct owned cards")]
    InvalidLoadout,
    #[msg("A loadout card is not owned by the player")]
    CardNotOwned,
    #[msg("Price window length is out of range")]
    InvalidWindow,
    #[msg("Stake is out of range")]
    InvalidStake,
    #[msg("Validator is not allowed")]
    ValidatorNotAllowed,
    #[msg("Session key must be distinct from both players and the other session key")]
    InvalidSessionKey,
    #[msg("Match is not in the required state")]
    InvalidMatchState,
    #[msg("This match is reserved for another player")]
    NotInvited,
    #[msg("A player cannot join their own match")]
    CannotJoinOwnMatch,
    #[msg("Signer is not a player or session key of this match")]
    NotAPlayer,
    #[msg("Wrong round")]
    WrongRound,
    #[msg("Wrong phase for this action")]
    WrongPhase,
    #[msg("The deadline for this action has passed")]
    DeadlinePassed,
    #[msg("Move already committed")]
    AlreadyCommitted,
    #[msg("Move already revealed or forfeited")]
    AlreadyResolved,
    #[msg("Reveal does not match the commitment")]
    CommitmentMismatch,
    #[msg("Card already played or out of range")]
    InvalidCard,
    #[msg("Invalid direction")]
    InvalidDirection,
    #[msg("Nothing to advance yet")]
    NothingToAdvance,
    #[msg("Randomness request is still pending")]
    SeedPending,
    #[msg("Randomness does not answer the pending request")]
    StaleRandomness,
    #[msg("Invalid oracle queue")]
    InvalidOracleQueue,
    #[msg("Expected the six price feed accounts in order")]
    InvalidPriceFeeds,
    #[msg("Match has already been settled")]
    AlreadySettled,
    #[msg("Only the winner can claim the reward")]
    NotWinner,
    #[msg("Reward already claimed")]
    RewardAlreadyClaimed,
    #[msg("Account does not match the match record")]
    AccountMismatch,
    #[msg("The match was re-created with different terms")]
    MatchChanged,
    #[msg("Only a decisive match in which both players revealed a move earns a reward")]
    RewardNotEligible,
    #[msg("Arithmetic overflow")]
    MathOverflow,
}
