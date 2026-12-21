"use client";

import { PublicKey } from "@solana/web3.js";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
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
import { formatSol, shortKey } from "@/lib/format";
import {
  HAS_HOUSE_BOT,
  HOUSE_BOT_KEYS,
  pickHouseBotKey,
} from "@/lib/house-bots";
import { RULES } from "@/lib/rules";
import { ErrorText, Panel } from "./panel";

const STAKES = [0n, 10_000_000n, 50_000_000n, 100_000_000n];
const WINDOWS = [10, 20, 30, 60];
const HOUSE_BOT = HAS_HOUSE_BOT;

type Opponent = "open" | "house" | "invite";

const OPPONENT_HINT: Record<Opponent, string> = {
  house: "Instant seat, free match.",
  open: "Listed until someone joins.",
  invite: "Only one wallet can take it.",
};

/** Joined radio chips for a small set of terms, all visible at once. */
function Chips<T extends string>({
  legend,
  options,
  value,
  onChange,
  disabled = false,
  hint,
}: {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const name = useId();
  const hintId = `${name}-hint`;
  return (
    <fieldset
      disabled={disabled}
      aria-describedby={hint ? hintId : undefined}
      className="flex min-w-0 flex-col gap-2"
    >
      <legend className="caps mb-2">{legend}</legend>
      <div
        className="grid gap-1.5"
        style={{
          gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        }}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex h-10 cursor-pointer items-center justify-center rounded-sm border border-line-strong bg-ground px-2 text-[0.8125rem] font-medium whitespace-nowrap text-ink-2 transition-[color,background-color,border-color] duration-150 ease-out hover:border-ink-3 hover:text-ink has-checked:border-ink has-checked:bg-ink has-checked:text-ground has-focus-visible:z-10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink has-disabled:cursor-not-allowed has-disabled:opacity-45"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      {hint && (
        <p id={hintId} className="text-xs leading-relaxed text-ink-3">
          {hint}
        </p>
      )}
    </fieldset>
  );
}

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
      const botKey = houseMatch ? pickHouseBotKey(HOUSE_BOT_KEYS) : null;
      const invited =
        botKey !== null
          ? new PublicKey(botKey)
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

  const opponents: { value: Opponent; label: string }[] = [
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
        className="flex flex-col gap-7"
        onSubmit={(event) => void submit(event)}
      >
        <CardPicker
          cards={cards}
          selected={selected}
          onChange={setSelected}
          legend="01 · Loadout"
        />

        <fieldset className="min-w-0">
          <legend className="caps mb-2.5">02 · Opponent</legend>
          <div
            className="grid gap-2"
            style={{
              gridTemplateColumns: `repeat(${opponents.length}, minmax(0, 1fr))`,
            }}
          >
            {opponents.map((option) => {
              const active = opponent === option.value;
              return (
                <label
                  key={option.value}
                  className="group relative flex cursor-pointer flex-col gap-1 rounded-sm border border-line-strong bg-ground p-3 transition-[border-color,background-color,translate] duration-150 ease-out hover:-translate-y-0.5 hover:border-ink-3 has-checked:border-ink has-checked:bg-raised has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink motion-reduce:hover:translate-y-0"
                >
                  <input
                    type="radio"
                    name="opponent"
                    value={option.value}
                    aria-label={option.label}
                    checked={active}
                    onChange={() => setOpponent(option.value)}
                    className="sr-only"
                  />
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-ink">
                      {option.label}
                    </span>
                    <span
                      aria-hidden
                      className={`size-2 shrink-0 rounded-full border transition-colors duration-150 ${
                        active
                          ? "border-ink bg-ink"
                          : "border-line-strong bg-ground"
                      }`}
                    />
                  </span>
                  <span className="text-xs leading-snug text-ink-3">
                    {OPPONENT_HINT[option.value]}
                  </span>
                </label>
              );
            })}
          </div>
          {opponent === "invite" && (
            <div className="mt-3 flex flex-col gap-1.5">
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
        </fieldset>

        <div className="flex flex-col gap-3">
          <p className="caps">03 · Terms</p>
          <div className="grid gap-5 rounded-sm border border-line bg-raised p-4 sm:grid-cols-2">
            <Chips
              legend="Price window"
              options={WINDOWS.map((w) => ({
                value: String(w),
                label: `${w} s`,
              }))}
              value={String(windowSecs)}
              onChange={(v) => setWindowSecs(Number(v))}
            />
            <Chips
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
                    ? `Winner takes ${formatSol(effectiveStake * 2n)}.`
                    : "Rating only, nothing at stake."
              }
            />
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-line pt-5">
          <dl className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-3">
            <div className="flex items-baseline gap-1.5">
              <dt>Best of</dt>
              <dd className="text-ink-2">{RULES.rounds}</dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt>Against</dt>
              <dd className="text-ink-2">{opponentLabel}</dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt>Window</dt>
              <dd className="figure text-ink-2">{windowSecs} s</dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt>Stake</dt>
              <dd className="text-ink-2">
                {effectiveStake > 0n
                  ? `${formatSol(effectiveStake)} each`
                  : "Free"}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dt>Rollup</dt>
              <dd className="text-ink-2">
                {validator ? (
                  <>
                    {validator.v.label}
                    {validator.ms !== null && (
                      <span className="figure"> · {validator.ms} ms</span>
                    )}
                  </>
                ) : noValidators ? (
                  "—"
                ) : (
                  "Finding the nearest rollup…"
                )}
              </dd>
            </div>
          </dl>
          {noValidators && (
            <p role="alert" className="text-sm leading-relaxed text-loss">
              No rollup validator is available for new matches.
            </p>
          )}
          <div>
            <Button
              type="submit"
              size="lg"
              className="w-full sm:w-auto sm:min-w-56"
              disabled={!ready || busy}
            >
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
              effect={`Creates the match${effectiveStake > 0n ? ` and escrows ${formatSol(effectiveStake)}` : ""}. Moves use a match-only session key: no wallet pop-ups until settlement.`}
            />
          )}
          <ErrorText error={error} />
        </div>
      </form>
    </Panel>
  );
}
