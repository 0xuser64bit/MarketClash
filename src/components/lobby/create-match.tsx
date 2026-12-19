"use client";

import { PublicKey } from "@solana/web3.js";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { OwnedCard } from "@/chain/client";
import { baseConnection, nearestValidator } from "@/chain/connections";
import { createMatch } from "@/chain/lobby";
import { ER_VALIDATORS, type ErValidator } from "@/chain/validators";
import { CardPicker } from "@/components/cards/card-picker";
import {
  requireSigner,
  useConfig,
  useProgram,
  useSigner,
} from "@/components/hooks/use-chain";
import { Button } from "@/components/ui/button";
import { SigningNote } from "@/components/ui/signing-note";
import { shortKey } from "@/components/wallet/wallet-button";
import { env } from "@/env";
import { formatSol } from "@/lib/format";
import { RULES } from "@/lib/rules";
import { ErrorText, Panel } from "./panel";

const STAKES = [0n, 10_000_000n, 50_000_000n, 100_000_000n];
const WINDOWS = [10, 20, 30, 60];
const HOUSE_BOT = env.NEXT_PUBLIC_HOUSE_BOT;

export function CreateMatch({ cards }: { cards: readonly OwnedCard[] }) {
  const program = useProgram();
  const signer = useSigner();
  const router = useRouter();
  const config = useConfig();
  const [picked, setSelected] = useState<string[] | null>(null);
  const selected =
    picked ?? cards.slice(0, RULES.loadoutSize).map((c) => c.mint.toBase58());
  const [stake, setStake] = useState(0n);
  const [windowSecs, setWindowSecs] = useState<number>(RULES.defaultWindowSecs);
  const [opponent, setOpponent] = useState<"open" | "house" | "invite">(
    HOUSE_BOT ? "house" : "open",
  );
  const [invite, setInvite] = useState("");
  const [validator, setValidator] = useState<{
    v: ErValidator;
    ms: number | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const allowed = useMemo(() => {
    const list = config.data?.allowedValidators;
    return list
      ? ER_VALIDATORS.filter((v) => list.some((k) => k.equals(v.identity)))
      : ER_VALIDATORS;
  }, [config.data]);

  useEffect(() => {
    let cancelled = false;
    void nearestValidator(allowed).then(({ validator: v, latencies }) => {
      if (!cancelled) setValidator({ v, ms: latencies[v.id] ?? null });
    });
    return () => {
      cancelled = true;
    };
  }, [allowed]);

  const houseMatch = opponent === "house";
  const effectiveStake = houseMatch ? 0n : stake;
  let inviteKey: PublicKey | null = null;
  let inviteError = "";
  if (opponent === "invite") {
    try {
      inviteKey = new PublicKey(invite.trim());
    } catch {
      inviteError = invite.trim() ? "Not a valid wallet address." : "";
    }
  }
  const loadout = selected
    .map((m) => cards.find((c) => c.mint.toBase58() === m))
    .filter((c): c is OwnedCard => !!c);
  const ready =
    loadout.length === RULES.loadoutSize &&
    validator !== null &&
    (opponent !== "invite" || inviteKey !== null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready || !validator) return;
    setBusy(true);
    setError(null);
    try {
      const invited =
        houseMatch && HOUSE_BOT
          ? new PublicKey(HOUSE_BOT)
          : opponent === "invite"
            ? inviteKey
            : null;
      const { address } = await createMatch(
        program,
        baseConnection(),
        requireSigner(signer),
        window.localStorage,
        {
          windowSecs,
          stakeLamports: effectiveStake,
          invited,
          validator: validator.v.identity,
          loadout,
        },
      );
      router.push(`/match/${address.toBase58()}`);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <Panel title="New match">
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => void submit(event)}
      >
        <CardPicker cards={cards} selected={selected} onChange={setSelected} />

        <fieldset>
          <legend className="text-sm font-medium">Opponent</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {(
              [
                ...(HOUSE_BOT ? [["house", "House bot (instant, free)"]] : []),
                ["open", "Anyone"],
                ["invite", "Invite a wallet"],
              ] as [typeof opponent, string][]
            ).map(([value, label]) => (
              <label
                key={value}
                className="cursor-pointer rounded-lg border border-white/15 px-3 py-2 text-sm has-[:checked]:border-violet-400 has-[:checked]:bg-violet-500/20 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet-400"
              >
                <input
                  type="radio"
                  name="opponent"
                  value={value}
                  className="sr-only"
                  checked={opponent === value}
                  onChange={() => setOpponent(value)}
                />
                {label}
              </label>
            ))}
          </div>
          {opponent === "invite" && (
            <div className="mt-3">
              <label htmlFor="invite" className="text-sm text-foreground/70">
                Wallet address to invite
              </label>
              <input
                id="invite"
                value={invite}
                onChange={(e) => setInvite(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 font-mono text-sm focus-visible:outline-2 focus-visible:outline-violet-400"
                aria-invalid={Boolean(inviteError)}
                aria-describedby="invite-error"
              />
              <p id="invite-error" className="mt-1 text-xs text-red-300">
                {inviteError}
              </p>
            </div>
          )}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Stake per player
            <select
              value={effectiveStake.toString()}
              disabled={houseMatch}
              onChange={(e) => setStake(BigInt(e.target.value))}
              className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 font-normal focus-visible:outline-2 focus-visible:outline-violet-400"
            >
              {STAKES.map((s) => (
                <option key={s.toString()} value={s.toString()}>
                  {s === 0n ? "Free (rating only)" : formatSol(s)}
                </option>
              ))}
            </select>
            {houseMatch && (
              <span className="text-xs font-normal text-foreground/50">
                House matches are free.
              </span>
            )}
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Price window
            <select
              value={windowSecs}
              onChange={(e) => setWindowSecs(Number(e.target.value))}
              className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 font-normal focus-visible:outline-2 focus-visible:outline-violet-400"
            >
              {WINDOWS.map((w) => (
                <option key={w} value={w}>
                  {w} seconds
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="text-sm text-foreground/60">
          Ephemeral Rollup:{" "}
          {validator ? (
            <>
              <span className="font-medium text-foreground">
                {validator.v.label}
              </span>
              {validator.ms !== null &&
                ` (${validator.ms} ms from you, nearest)`}
            </>
          ) : (
            "measuring latency…"
          )}
        </p>

        <div className="flex flex-col gap-2">
          <Button type="submit" disabled={!ready || busy}>
            {busy ? "Waiting for wallet…" : "Create match"}
          </Button>
          {signer && (
            <SigningNote
              payer={shortKey(signer.publicKey.toBase58())}
              effect={`Creates the match${effectiveStake > 0n ? ` and escrows ${formatSol(effectiveStake)}` : ""}. Moves are signed by a match-only session key, with no more wallet pop-ups until settlement.`}
            />
          )}
          <ErrorText error={error} />
        </div>
      </form>
    </Panel>
  );
}
