/**
 * Reads MagicBlock pricing-oracle feeds (`PriceUpdateV3` accounts) for display. The
 * program performs its own validation; this decoder only feeds the UI.
 */

import { type Connection, PublicKey } from "@solana/web3.js";
import { ASSETS } from "@/lib/rules";
import { ORACLE_PROGRAM_ID } from "./program";

/** sha256("account:PriceUpdateV3")[0..8]. */
const DISCRIMINATOR = [234, 161, 14, 36, 172, 239, 15, 232];

export interface FeedPrice {
  /** Raw integer price; scale with the asset's exponent. */
  readonly price: bigint;
  /** Unix seconds when the upstream price was published. */
  readonly publishTime: number;
}

/** Decodes a feed account, or returns null when the bytes are not a price update. */
export function decodeFeed(data: Uint8Array): FeedPrice | null {
  if (data.length < 8 + 32 + 1 + 32 + 8 + 8 + 4 + 8) return null;
  for (let i = 0; i < 8; i += 1) {
    if (data[i] !== DISCRIMINATOR[i]) return null;
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let offset = 8 + 32; // discriminator + write authority
  const level = data[offset];
  if (level !== 0 && level !== 1) return null; // Partial or Full only
  offset += level === 0 ? 2 : 1; // VerificationLevel::Partial carries a u8
  offset += 32; // feed id
  if (offset + 8 + 8 + 4 + 8 > data.length) return null;
  const price = view.getBigInt64(offset, true);
  offset += 8 + 8 + 4; // price, conf, exponent
  const publishTime = Number(view.getBigInt64(offset, true));
  if (price <= 0n) return null;
  return { price, publishTime };
}

export const FEED_KEYS: readonly PublicKey[] = ASSETS.map(
  (a) => new PublicKey(a.feed),
);

/** Latest price per asset (in `ASSETS` order) from an ER connection; null when unreadable. */
export async function fetchPrices(
  connection: Connection,
): Promise<(FeedPrice | null)[]> {
  const accounts = await connection.getMultipleAccountsInfo(
    [...FEED_KEYS],
    "processed",
  );
  return accounts.map((account) =>
    account && account.owner.equals(ORACLE_PROGRAM_ID)
      ? decodeFeed(account.data)
      : null,
  );
}
