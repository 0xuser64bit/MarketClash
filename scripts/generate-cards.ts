/**
 * Writes the card artwork and metadata JSON for every template to public/cards/.
 *   pnpm cards:generate
 * `src/lib/card-art.test.ts` fails if the committed files drift from the generator.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { allCardFiles } from "../src/lib/card-art";

const out = join(import.meta.dirname, "..", "public", "cards");
const files = allCardFiles();
mkdirSync(out, { recursive: true });
for (const [slug, svg, json] of files) {
  writeFileSync(join(out, `${slug}.svg`), svg);
  writeFileSync(join(out, `${slug}.json`), json);
}
// A CLI's output, like scripts/e2e-devnet.ts; the app's logger is for runtime code.
console.log(`Wrote ${files.length} card templates to ${out}`);
