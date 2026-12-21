import type { WalletName } from "@solana/wallet-adapter-base";
import {
  BaseSignerWalletAdapter,
  type SupportedTransactionVersions,
  type TransactionOrVersionedTransaction,
  WalletNotConnectedError,
  WalletNotReadyError,
  WalletReadyState,
} from "@solana/wallet-adapter-base";
import { Keypair, type PublicKey, Transaction } from "@solana/web3.js";
import type { SolanaCluster } from "@/chain/cluster";
import { SITE_URL } from "@/lib/site";

export const GUEST_WALLET_NAME =
  "Guest wallet (devnet)" as WalletName<"Guest wallet (devnet)">;
export const GUEST_STORAGE_KEY = "market-clash:guest-wallet";

const ICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    // The site's mark (an M drawn as a rising price line over a hairline tape) in
    // paper-white on the ink action tile.
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#181613"/><g transform="translate(2.8 1.8) scale(1.1)" fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round"><path d="M2.6 21.2H21.4" stroke-width=".8" opacity=".36"/><path d="M2.6 21.2V19.95M21.4 21.2V19.95" stroke-width=".8" opacity=".6"/><path d="M12 21.2V19.95" stroke-width=".8" opacity=".42"/><path d="M3.7 19.4 7 6 11.75 14.7 16 4.9 20.3 19.4" stroke-width="2.15"/></g></svg>',
  );

interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface GuestWalletOptions {
  /** The cluster the app talks to. The wallet refuses to work on mainnet. */
  readonly cluster: SolanaCluster;
  readonly store?: () => Store | null;
  /** Rejects unless the app's RPC really serves a test cluster (checked on first connect). */
  readonly verifyCluster?: () => Promise<void>;
}

/**
 * A throwaway devnet wallet kept in this browser, so anyone can play without installing
 * a wallet (ADR 0013). Its secret key sits in localStorage, readable by any script on
 * the page, so it is for valueless devnet SOL only: on mainnet it reports itself
 * unsupported and refuses to connect, whoever registers it.
 */
export class GuestWalletAdapter extends BaseSignerWalletAdapter<"Guest wallet (devnet)"> {
  readonly name = GUEST_WALLET_NAME;
  readonly url = SITE_URL;
  readonly icon = ICON;
  readonly supportedTransactionVersions: SupportedTransactionVersions = new Set(
    ["legacy", 0] as const,
  );
  readonly readyState: WalletReadyState;
  private readonly store: () => Store | null;
  private readonly mainnet: boolean;
  private readonly verifyCluster: () => Promise<void>;
  private verified = false;
  private keypair: Keypair | null = null;
  private pending: Promise<void> | null = null;

  constructor({
    cluster,
    store = browserStorage,
    verifyCluster = () => Promise.resolve(),
  }: GuestWalletOptions) {
    super();
    this.store = store;
    this.verifyCluster = verifyCluster;
    this.mainnet = cluster === "mainnet-beta";
    this.readyState =
      this.mainnet || typeof window === "undefined"
        ? WalletReadyState.Unsupported
        : WalletReadyState.Loadable;
  }

  get publicKey(): PublicKey | null {
    return this.keypair?.publicKey ?? null;
  }

  get connecting(): boolean {
    return this.pending !== null;
  }

  connect(): Promise<void> {
    if (this.mainnet)
      return Promise.reject(
        new WalletNotReadyError("The guest wallet only works on devnet."),
      );
    // A second caller waits for the connect in flight instead of returning early.
    this.pending ??= this.open().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  private async open(): Promise<void> {
    // Complete asynchronously, like an extension wallet, and always announce the key:
    // the provider may have reset its state (StrictMode remounts) since a prior connect.
    await Promise.resolve();
    if (!this.verified) {
      await this.verifyCluster().catch((cause: unknown) => {
        throw new WalletNotReadyError(
          "The guest wallet only works on devnet.",
          cause,
        );
      });
      this.verified = true;
    }
    if (!this.keypair) {
      const store = this.store();
      if (!store)
        throw new WalletNotReadyError(
          "The guest wallet needs this browser's local storage.",
        );
      this.keypair = loadOrCreate(store);
    }
    this.emit("connect", this.keypair.publicKey);
  }

  async disconnect(): Promise<void> {
    // The key stays stored, so reconnecting restores the same guest and its cards.
    this.keypair = null;
    this.emit("disconnect");
  }

  async signTransaction<
    T extends TransactionOrVersionedTransaction<
      this["supportedTransactionVersions"]
    >,
  >(transaction: T): Promise<T> {
    const keypair = this.keypair;
    if (!keypair) throw new WalletNotConnectedError();
    if (transaction instanceof Transaction) transaction.partialSign(keypair);
    else transaction.sign([keypair]);
    return transaction;
  }
}

/** localStorage, or null on the server or where the browser blocks it (privacy modes). */
function browserStorage(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function loadOrCreate(store: Store): Keypair {
  const saved = store.getItem(GUEST_STORAGE_KEY);
  if (saved) {
    try {
      return Keypair.fromSecretKey(
        Uint8Array.from(JSON.parse(saved) as number[]),
      );
    } catch {
      // Corrupt entry: replace it below.
    }
  }
  const keypair = Keypair.generate();
  store.setItem(GUEST_STORAGE_KEY, JSON.stringify([...keypair.secretKey]));
  return keypair;
}
