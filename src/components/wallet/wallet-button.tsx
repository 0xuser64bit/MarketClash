"use client";

import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { useEffect, useId, useRef, useState } from "react";
import { addressUrl } from "@/chain/explorer";
import { type ButtonVariant, buttonClass } from "@/components/ui/button";
import { shortKey } from "@/lib/format";
import { GUEST_WALLET_NAME } from "./guest-wallet";

const INSTALL_LINKS = [
  { name: "Phantom", href: "https://phantom.com/download" },
  { name: "Backpack", href: "https://backpack.app/download" },
  { name: "Solflare", href: "https://solflare.com/download" },
];

// Re-exported: many components import it from here.
export { shortKey };

/** The connected account: its key, copy, explorer and disconnect. */
function AccountMenu({ address, icon }: { address: string; icon?: string }) {
  const { disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item =
    "flex h-9 w-full items-center rounded-xs px-3 text-left text-sm text-ink-2 hover:bg-line/60 hover:text-ink";
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Wallet ${shortKey(address)}`}
        className="flex h-9 items-center gap-2 rounded-sm border border-line-strong px-3 text-sm text-ink transition-colors hover:border-ink-3"
      >
        {icon && (
          // eslint-disable-next-line @next/next/no-img-element -- data URI from the wallet
          <img src={icon} alt="" width={14} height={14} />
        )}
        <span className="figure">{shortKey(address)}</span>
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-56 rounded-sm border border-line-strong bg-raised p-1 shadow-lift">
          <p className="caps px-3 pt-2 pb-1">Connected on devnet</p>
          <p className="figure truncate px-3 pb-2 text-xs text-ink-3">
            {address}
          </p>
          <div className="my-1 h-px bg-line" />
          <button
            type="button"
            className={item}
            onClick={() => {
              void Promise.resolve()
                .then(() => {
                  if (!navigator.clipboard) throw new Error("No clipboard");
                  return navigator.clipboard.writeText(address);
                })
                .then(
                  () => setCopy("copied"),
                  // Clipboard access can be missing or denied; say so instead of failing silently.
                  () => setCopy("failed"),
                )
                .finally(() => setTimeout(() => setCopy("idle"), 1500));
            }}
          >
            <span aria-live="polite">
              {copy === "copied"
                ? "Copied"
                : copy === "failed"
                  ? "Copy blocked by the browser"
                  : "Copy address"}
            </span>
          </button>
          <a
            className={item}
            href={addressUrl(address)}
            target="_blank"
            rel="noreferrer"
          >
            View on explorer ↗
          </a>
          <button
            type="button"
            className={`${item} text-loss hover:text-loss`}
            onClick={() => {
              setOpen(false);
              void disconnect();
            }}
          >
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}

/** The adapter Solana's wallet adapter adds on Android browsers with no extension. */
const MOBILE_WALLET_ADAPTER = "Mobile Wallet Adapter";

/** One line under each wallet in the picker: what choosing it does. */
export function walletHint(name: string): string {
  if (name === GUEST_WALLET_NAME)
    return "No install. A devnet-only key kept in this browser, funded by the faucet.";
  if (name === MOBILE_WALLET_ADAPTER)
    return "Opens a wallet app on this phone. Switch it to devnet first.";
  return "Installed in this browser. Switch it to devnet first.";
}

/**
 * Connect / account control with a Wallet Standard picker. The guest wallet leads the
 * list when nothing is installed; wallets are asked to switch to devnet.
 */
export function WalletButton({
  variant = "primary",
}: {
  /** The header uses `secondary`, so a page keeps its one paper button. */
  variant?: ButtonVariant;
}) {
  const { wallets, wallet, publicKey, connecting, select, connect } =
    useWallet();
  const dialog = useRef<HTMLDialogElement>(null);
  // The header and a page can both show this button, so the title id must be unique.
  const titleId = useId();
  // Wallet detection only happens in the browser; the list renders once the picker opens
  // so server and client HTML match.
  const [pickerOpen, setPickerOpen] = useState(false);
  // Installed wallets first, then loadable ones (the guest wallet).
  const available = wallets
    .filter(
      (w) =>
        w.readyState === WalletReadyState.Installed ||
        w.readyState === WalletReadyState.Loadable,
    )
    .sort(
      (a, b) =>
        Number(b.readyState === WalletReadyState.Installed) -
        Number(a.readyState === WalletReadyState.Installed),
    );

  useEffect(() => {
    if (publicKey) dialog.current?.close();
  }, [publicKey]);

  if (publicKey) {
    return (
      <AccountMenu address={publicKey.toBase58()} icon={wallet?.adapter.icon} />
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPickerOpen(true);
          dialog.current?.showModal();
        }}
        disabled={connecting}
        className={buttonClass(
          variant,
          "",
          variant === "primary" ? "md" : "sm",
        )}
      >
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
      <dialog
        ref={dialog}
        onClose={() => setPickerOpen(false)}
        aria-labelledby={titleId}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-sm border border-line-strong bg-raised p-6 text-ink shadow-lift sm:p-8"
      >
        <h2 id={titleId} className="font-serif text-2xl">
          Connect a wallet
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">
          Market Clash runs on Solana devnet, where SOL is free test money. Use
          the guest wallet to start in one click, or switch your own wallet to
          devnet.
        </p>
        {pickerOpen && available.length > 0 && (
          <ul className="mt-6 flex flex-col border-t border-line">
            {available.map((w) => (
              <li key={w.adapter.name} className="border-b border-line">
                <button
                  type="button"
                  onClick={() => {
                    // Re-picking the remembered wallet does not trigger auto-connect again.
                    if (wallet?.adapter.name === w.adapter.name)
                      void connect().catch(() => {});
                    else select(w.adapter.name);
                  }}
                  className="group flex w-full items-center gap-4 px-1 py-4 text-left"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- data URI from the wallet */}
                  <img src={w.adapter.icon} alt="" width={28} height={28} />
                  <span className="flex flex-1 flex-col gap-0.5">
                    <span className="font-medium text-ink group-hover:underline">
                      {w.adapter.name}
                    </span>
                    <span className="text-xs leading-relaxed text-ink-3">
                      {walletHint(w.adapter.name)}
                    </span>
                  </span>
                  <span aria-hidden className="text-ink-3 group-hover:text-ink">
                    →
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {pickerOpen && available.length === 0 && (
          <div className="mt-6 border-t border-line pt-4 text-sm text-ink-2">
            <p>No Solana wallet found in this browser. Install one:</p>
            <ul className="mt-2 flex gap-4">
              {INSTALL_LINKS.map((link) => (
                <li key={link.name}>
                  <a
                    className="text-ink underline"
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {link.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        <form method="dialog" className="mt-6 flex justify-end">
          <button type="submit" className={buttonClass("quiet", "", "sm")}>
            Cancel
          </button>
        </form>
      </dialog>
    </>
  );
}
