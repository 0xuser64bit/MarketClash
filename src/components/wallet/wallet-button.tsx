"use client";

import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { useEffect, useRef, useState } from "react";
import { addressUrl } from "@/chain/explorer";
import { GUEST_WALLET_NAME } from "./guest-wallet";

const INSTALL_LINKS = [
  { name: "Phantom", href: "https://phantom.com/download" },
  { name: "Backpack", href: "https://backpack.app/download" },
  { name: "Solflare", href: "https://solflare.com/download" },
];

export function shortKey(key: string): string {
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}

/** Connect / account button with a Wallet Standard picker. Wallets switch to devnet. */
export function WalletButton() {
  const {
    wallets,
    wallet,
    publicKey,
    connecting,
    select,
    connect,
    disconnect,
  } = useWallet();
  const dialog = useRef<HTMLDialogElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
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
    const address = publicKey.toBase58();
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-violet-400"
        >
          {wallet?.adapter.icon && (
            // eslint-disable-next-line @next/next/no-img-element -- data URI from the wallet
            <img src={wallet.adapter.icon} alt="" width={16} height={16} />
          )}
          <span className="font-mono">{shortKey(address)}</span>
        </button>
        {menuOpen && (
          <div className="absolute right-0 z-20 mt-2 w-48 rounded-lg border border-white/10 bg-[#141821] p-1 shadow-xl">
            <button
              type="button"
              className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-white/5"
              onClick={() => {
                void navigator.clipboard.writeText(address);
                setMenuOpen(false);
              }}
            >
              Copy address
            </button>
            <a
              className="block rounded-md px-3 py-2 text-sm hover:bg-white/5"
              href={addressUrl(address)}
              target="_blank"
              rel="noreferrer"
            >
              View on explorer
            </a>
            <button
              type="button"
              className="w-full rounded-md px-3 py-2 text-left text-sm text-red-300 hover:bg-white/5"
              onClick={() => {
                setMenuOpen(false);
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

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPickerOpen(true);
          dialog.current?.showModal();
        }}
        disabled={connecting}
        className="rounded-lg bg-violet-500 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:opacity-60"
      >
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
      <dialog
        ref={dialog}
        onClose={() => setPickerOpen(false)}
        aria-labelledby="wallet-dialog-title"
        className="m-auto w-full max-w-sm rounded-2xl border border-white/10 bg-[#11151d] p-6 text-foreground backdrop:bg-black/70"
      >
        <h2 id="wallet-dialog-title" className="text-lg font-semibold">
          Connect a wallet
        </h2>
        <p className="mt-1 text-sm text-foreground/60">
          Market Clash runs on Solana devnet. Switch your wallet to devnet; test
          SOL is free at faucet.solana.com.
        </p>
        {pickerOpen && (
          <ul className="mt-4 flex flex-col gap-2">
            {available.map((w) => (
              <li key={w.adapter.name}>
                <button
                  type="button"
                  onClick={() => {
                    // Re-picking the remembered wallet does not trigger auto-connect again.
                    if (wallet?.adapter.name === w.adapter.name)
                      void connect().catch(() => {});
                    else select(w.adapter.name);
                  }}
                  className="flex w-full items-center gap-3 rounded-lg border border-white/10 px-3 py-2.5 text-left hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-violet-400"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- data URI from the wallet */}
                  <img src={w.adapter.icon} alt="" width={24} height={24} />
                  <span className="flex flex-col">
                    <span className="font-medium">{w.adapter.name}</span>
                    {w.adapter.name === GUEST_WALLET_NAME && (
                      <span className="text-xs text-foreground/55">
                        No install: a devnet-only key kept in this browser,
                        funded by the faucet.
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {pickerOpen && available.length === 0 && (
          <div className="mt-4 text-sm text-foreground/70">
            <p>No Solana wallet found in this browser. Install one:</p>
            <ul className="mt-2 flex gap-3">
              {INSTALL_LINKS.map((link) => (
                <li key={link.name}>
                  <a
                    className="text-violet-300 underline"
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
        <form method="dialog" className="mt-5 text-right">
          <button
            type="submit"
            className="rounded-lg px-3 py-2 text-sm text-foreground/70 hover:bg-white/5"
          >
            Cancel
          </button>
        </form>
      </dialog>
    </>
  );
}
