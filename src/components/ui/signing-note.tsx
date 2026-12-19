/**
 * What a wallet signature will do, shown before the wallet asks (frontend rules: cluster,
 * fee payer and effect). Set like the small print under a ticket: cluster, payer, effect.
 */
export function SigningNote({
  payer,
  effect,
}: {
  payer: string;
  effect: string;
}) {
  return (
    <p className="text-xs leading-relaxed text-ink-3">
      <span className="font-medium text-ink-2">Devnet</span>
      <span aria-hidden> · </span>
      Fee payer <span className="figure text-ink-2">{payer}</span>
      <span aria-hidden> · </span>
      {effect}
    </p>
  );
}
