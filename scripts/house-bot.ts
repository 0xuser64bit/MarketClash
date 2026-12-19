/**
 * Runs the Market Clash house bot (ADR 0012). Configuration comes from the environment
 * and is validated by src/bot/config.ts:
 *
 *   HOUSE_BOT_KEYPAIR      keypair file (default ~/.config/market-clash/house-bot.json)
 *   HOUSE_BOT_CREATE       1 to create the keypair file if it is missing
 *   HOUSE_BOT_DATA         session keys and move salts (default ~/.config/market-clash/house-bot-data)
 *   HOUSE_BOT_RPC_URL      devnet RPC (default https://rpc.magicblock.app/devnet)
 *   HOUSE_BOT_OPEN_AFTER   seconds before taking an untaken free open match (0 = never)
 *   HOUSE_BOT_MIN_BALANCE  SOL below which it asks the devnet faucet for more
 *   NEXT_PUBLIC_LOG_LEVEL  debug | info | warn | error
 *
 *   HOUSE_BOT_CREATE=1 pnpm bot
 */

import { parseBotConfig } from "../src/bot/config";
import { HouseBot } from "../src/bot/house-bot";

const bot = new HouseBot(parseBotConfig(process.env));
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => bot.stop());
}
bot.run().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
