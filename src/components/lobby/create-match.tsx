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
import { Segmented, type SegmentedOption } from "@/components/ui/segmented";
import { SigningNote } from "@/components/ui/signing-note";
import { env } from "@/env";
import { formatSol, shortKey } from "@/lib/format";
import { RULES } from "@/lib/rules";
import { ErrorText, Panel } from "./panel";

const STAKES = [0n, 10_000_000n, 50_000_000n, 100_000_000n];
const WINDOWS = [10, 20, 30, 60];
const HOUSE_BOT = env.NEXT_PUBLIC_HOUSE_BOT;

type Opponent = "open" | "house" | "invite";

const OPPONENT_HINT: Record<Opponent, string> = {
  house: "Always online, joins in seconds. Free matches only.",
  open: "Listed in the lobby until someone takes the seat.",
  invite: "Only this wallet can take the seat.",
};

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
  const [opponent, setOpponent] = useState<Opponent>(
    HOUSE_BOT ? "house" : "open",
  );
  const [invite, setInvite] = useState("");
  const [measured, setMeasured] = useState<{
    key: string;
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
  const allowedKey = allowed.map((v) => v.id).join(",");
  const noValidators = config.data !== undefined && allowed.length === 0;
  const validator =
    !noValidators && measured?.key === allowedKey
      ? { v: measured.v, ms: measured.ms }
      : null;

  useEffect(() => {
    if (allowed.length === 0) return;
    let cancelled = false;
    void nearestValidator(allowed)
      .then(({ validator: v, latencies }) => {
        const ms = latencies[v.id];
        if (!cancelled)
          setMeasured({
            key: allowedKey,
            v,
            ms: ms !== undefined && Number.isFinite(ms) ? Math.round(ms) : null,
          });
      })
      .catch(() => {
        if (!cancelled) setMeasured(null);
      });
    return () => {
      cancelled = true;
    };
  }, [allowed, allowedKey]);

  const houseMatch = opponent === "house";
  const effectiveStake = houseMatch ? 0n : stake;
  let inviteKey: PublicKey | null = null;
  let inviteError = "";
  if (opponent === "invite") {
    const text = invite.trim();
    try {
      inviteKey = new PublicKey(text);
      if (signer && inviteKey.equals(signer.publicKey)) {
        inviteError = "You cannot invite your own wallet.";
      }
    } catch {
      inviteError = text ? "Not a valid wallet address." : "";
    }
  }
  const loadout = selected
    .map((m) => cards.find((c) => c.mint.toBase58() === m))
    .filter((c): c is OwnedCard => !!c);
  const ready =
    loadout.length === RULES.loadoutSize &&
    validator !== null &&
    !noValidators &&
    !inviteError &&
    (opponent !== "invite" || inviteKey !== null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !ready || !validator) return;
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
      // The push does not always unmount this page: the router cache can keep the
      // lobby's React tree alive and restore it on the way back, so clear busy here
      // or the restored button looks stuck on "Waiting for wallet…".
      setBusy(false);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  const opponents: SegmentedOption<Opponent>[] = [
    ...(HOUSE_BOT ? [{ value: "house" as const, label: "House bot" }] : []),
    { value: "open", label: "Anyone" },
    { value: "invite", label: "Invite" },
  ];
  const opponentLabel =
    opponent === "house"
      ? "the house bot"
      : opponent === "invite"
        ? inviteKey
          ? shortKey(inviteKey.toBase58())
          : "an invited wallet"
        : "anyone";

  return (
    <Panel title="New match">
      <form
        className="flex flex-col gap-8"
        onSubmit={(event) => void submit(event)}
      >
        <CardPicker
          cards={cards}
          selected={selected}
          onChange={setSelected}
          legend="1 · Loadout"
        />

        <div className="flex flex-col gap-3">
          <Segmented
            legend="2 · Opponent"
            options={opponents}
            value={opponent}
            onChange={setOpponent}
            hint={OPPONENT_HINT[opponent]}
          />
          {opponent === "invite" && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="invite" className="text-sm text-ink-2">
                Wallet address to invite
              </label>
              <input
                id="invite"
                name="invite"
                value={invite}
                onChange={(e) => setInvite(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="Paste their address…"
                className="figure h-10 w-full rounded-sm border border-line-strong bg-sunken px-3 text-sm text-ink placeholder:text-ink-3 aria-invalid:border-loss"
                aria-invalid={Boolean(inviteError)}
                aria-describedby="invite-error"
              />
              <p id="invite-error" className="min-h-4 text-xs text-loss">
                {inviteError}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <p className="caps">3 · Terms</p>
          <div className="grid gap-6 sm:grid-cols-2">
            <Segmented
              legend="Price window"
              options={WINDOWS.map((w) => ({
                value: String(w),
                label: `${w} s`,
              }))}
              value={String(windowSecs)}
              onChange={(v) => setWindowSecs(Number(v))}
            />
            <Segmented
              legend="Stake per player, SOL"
              options={STAKES.map((s) => ({
                value: s.toString(),
                label: s === 0n ? "Free" : formatSol(s).replace(" SOL", ""),
              }))}
              value={effectiveStake.toString()}
              onChange={(v) => setStake(BigInt(v))}
              disabled={houseMatch}
              hint={
                houseMatch
                  ? "House matches are free."
                  : effectiveStake > 0n
                    ? `Escrowed in the program vault; the winner takes ${formatSol(effectiveStake * 2n)}.`
                    : "Rating only, nothing at stake."
              }
            />
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-line pt-6">
          <p className="text-sm leading-relaxed text-ink-2">
            Best of {RULES.rounds} against{" "}
            <span className="text-ink">{opponentLabel}</span>,{" "}
            <span className="figure whitespace-nowrap text-ink">
              {windowSecs} s
            </span>{" "}
            price windows,{" "}
            <span className="text-ink">
              {effectiveStake > 0n
                ? `${formatSol(effectiveStake)} each`
                : "free"}
            </span>
            .{" "}
            {validator ? (
              <>
                Runs on the{" "}
                <span className="text-ink">{validator.v.label}</span> rollup
                {validator.ms !== null && (
                  <>
                    ,{" "}
                    <span className="figure whitespace-nowrap text-ink">
                      {validator.ms} ms
                    </span>{" "}
                    from you (the nearest)
                  </>
                )}
                .
              </>
            ) : (
              <span className="text-ink-3">Finding the nearest rollup…</span>
            )}
          </p>
          {noValidators && (
            <p role="alert" className="text-sm leading-relaxed text-loss">
              No rollup validator is available for new matches.
            </p>
          )}
          <div>
            <Button type="submit" size="lg" disabled={!ready || busy}>
              {busy
                ? "Waiting for wallet…"
                : loadout.length < RULES.loadoutSize
                  ? `Pick ${RULES.loadoutSize - loadout.length} more`
                  : "Create match"}
            </Button>
          </div>
          {signer && (
            <SigningNote
              payer={shortKey(signer.publicKey.toBase58())}
              effect={`Creates the match${effectiveStake > 0n ? ` and escrows ${formatSol(effectiveStake)}` : ""}. Moves are then signed by a match-only session key: no more wallet pop-ups until settlement.`}
            />
          )}
          <ErrorText error={error} />
        </div>
      </form>
    </Panel>
  );
}
