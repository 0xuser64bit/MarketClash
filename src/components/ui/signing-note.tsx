/**
 * What a wallet signature will do, shown before the wallet asks (frontend rules: cluster,
 * fee payer and effect).
 */
export function SigningNote({
  payer,
  effect,
}: {
  payer: string;
  effect: string;
}) {
  return (
    <p className="text-xs text-foreground/55">
      <span className="rounded bg-amber-400/15 px-1.5 py-0.5 font-medium text-amber-200">
        Devnet
      </span>{" "}
      Fee payer: <span className="font-mono">{payer}</span>. {effect}
    </p>
  );
}
