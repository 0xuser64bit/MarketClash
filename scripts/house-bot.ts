/**
 * Runs the Market Clash house bot (ADR 0012 and 0014). Configuration comes from
 * the environment and is validated by src/bot/config.ts:
 *
 *   HOUSE_BOT_KEYPAIR      keypair file (default ~/.config/market-clash/house-bot.json)
 *   HOUSE_BOT_KEYPAIRS     comma-separated keypair files to run a pool of bots; each
 *                          worker gets its own data dir (bot-1, bot-2, …)
 *   HOUSE_BOT_CREATE       1 to create missing keypair files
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

const config = parseBotConfig(process.env);
const bots = config.workers.map(
  (worker) =>
    new HouseBot({
      ...config,
      keypairPath: worker.keypairPath,
      dataDir: worker.dataDir,
    }),
);
const stopAll = () => {
  for (const bot of bots) bot.stop();
};
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, stopAll);
}
Promise.all(bots.map((bot) => bot.run())).catch((err: unknown) => {
  console.error(err);
  stopAll();
  process.exitCode = 1;
});
