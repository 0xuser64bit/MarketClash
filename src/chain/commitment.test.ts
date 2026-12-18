// @vitest-environment node
import { createHash } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { commitmentHash, randomSalt } from "./commitment";

describe("commitmentHash", () => {
  const match = new PublicKey("GXB7MNu4CWRCUPvyfkFPCnuXQLbaShgSuhFsVbZ6sK6j");

  it("hashes match ‖ round ‖ seat ‖ card ‖ direction ‖ salt like the program", async () => {
    const salt = Uint8Array.from({ length: 32 }, (_, i) => i);
    const expected = createHash("sha256")
      .update(match.toBuffer())
      .update(Buffer.from([2, 1, 0, 1]))
      .update(salt)
      .digest();
    expect(Buffer.from(await commitmentHash(match, 2, 1, 0, 1, salt))).toEqual(
      expected,
    );
  });

  it("changes with any field and requires a 32-byte salt", async () => {
    const salt = randomSalt();
    expect(salt).toHaveLength(32);
    const a = await commitmentHash(match, 0, 0, 0, 0, salt);
    const b = await commitmentHash(match, 0, 0, 0, 1, salt);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
    await expect(
      commitmentHash(match, 0, 0, 0, 0, new Uint8Array(31)),
    ).rejects.toThrow(RangeError);
  });
});
