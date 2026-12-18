#!/usr/bin/env node
// Copies the Anchor build's IDL and TS types into src/chain/idl (ADR 0007).
// Run after `pnpm anchor:build` whenever the program's interface changes.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("src/chain/idl", { recursive: true });
copyFileSync(
  "anchor/target/idl/market_clash.json",
  "src/chain/idl/market_clash.json",
);
copyFileSync(
  "anchor/target/types/market_clash.ts",
  "src/chain/idl/market_clash.ts",
);
console.log("Copied the market_clash IDL and types into src/chain/idl.");
