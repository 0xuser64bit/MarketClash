// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import idl from "./idl/market_clash.json";
import { PROGRAM_IDENTITY } from "./client";
import { PROGRAM_ID, matchPda, u64Le, vaultPda } from "./program";

const programSrc = join(process.cwd(), "anchor/programs/market-clash/src");
const read = (file: string) => readFileSync(join(programSrc, file), "utf8");

describe("the committed IDL matches the program source", () => {
  it("has the declared program id", () => {
    const declared = /declare_id!\("([1-9A-HJ-NP-Za-km-z]+)"\)/.exec(
      read("lib.rs"),
    )?.[1];
    expect(idl.address).toBe(declared);
    expect(PROGRAM_ID.toBase58()).toBe(declared);
  });

  it("lists every program instruction", () => {
    const lib = read("lib.rs");
    const body = lib.slice(lib.indexOf("pub mod market_clash"));
    const fns = [...body.matchAll(/pub fn (\w+)/g)].map((m) => m[1]);
    // `process_undelegation` is injected by `#[ephemeral]`.
    const names = idl.instructions
      .map((ix) => ix.name)
      .filter((n) => n !== "process_undelegation");
    expect(names.sort()).toEqual([...fns].sort());
  });

  it("lists the program errors in order", () => {
    const errors = read("errors.rs");
    const variants = [...errors.matchAll(/^\s{4}([A-Z]\w+),$/gm)].map(
      (m) => m[1],
    );
    expect(idl.errors.map((e) => e.name)).toEqual(variants);
  });
});

describe("addresses", () => {
  it("encodes u64 seeds little-endian", () => {
    expect([...u64Le(1n)]).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
    expect([...u64Le(0x0102n)]).toEqual([2, 1, 0, 0, 0, 0, 0, 0]);
  });

  it("derives match and vault PDAs from the program seeds", () => {
    const creator = new PublicKey(
      "8ttfqCTZUd2cynZsUhrrGxJU873zeJCgiGTZWJCxk83d",
    );
    const expected = PublicKey.findProgramAddressSync(
      [
        Buffer.from("match"),
        creator.toBuffer(),
        Buffer.from([7, 0, 0, 0, 0, 0, 0, 0]),
      ],
      PROGRAM_ID,
    )[0];
    expect(matchPda(creator, 7n).equals(expected)).toBe(true);
    const vault = PublicKey.findProgramAddressSync(
      [Buffer.from("vault"), expected.toBuffer()],
      PROGRAM_ID,
    )[0];
    expect(vaultPda(expected).equals(vault)).toBe(true);
  });

  it("uses the VRF identity PDA the program signs with", () => {
    const requestSeed = idl.instructions.find(
      (ix) => ix.name === "request_seed",
    );
    const identity = requestSeed?.accounts.find(
      (a) => a.name === "program_identity",
    );
    const seed = (identity as { pda?: { seeds: { value?: number[] }[] } }).pda
      ?.seeds[0]?.value;
    expect(Buffer.from(seed ?? []).toString()).toBe("identity");
    expect(
      PROGRAM_IDENTITY.equals(
        PublicKey.findProgramAddressSync(
          [Buffer.from("identity")],
          PROGRAM_ID,
        )[0],
      ),
    ).toBe(true);
  });
});
