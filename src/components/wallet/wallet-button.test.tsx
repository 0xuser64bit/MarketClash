import { Keypair, type PublicKey } from "@solana/web3.js";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GUEST_WALLET_NAME } from "./guest-wallet";
import { WalletButton, shortKey, walletHint } from "./wallet-button";

const wallet = vi.hoisted(() => ({
  publicKey: null as PublicKey | null,
  disconnect: vi.fn(() => Promise.resolve()),
}));

vi.mock("@solana/wallet-adapter-react", () => ({
  useWallet: () => ({
    wallets: [],
    wallet: null,
    publicKey: wallet.publicKey,
    connecting: false,
    select: vi.fn(),
    connect: vi.fn(),
    disconnect: wallet.disconnect,
  }),
}));
// The explorer module derives cluster URLs from env at import; the menu only needs a link.
vi.mock("@/chain/explorer", () => ({
  addressUrl: (a: string) => `https://explorer.test/${a}`,
}));

beforeEach(() => {
  wallet.publicKey = null;
  wallet.disconnect.mockClear();
});

describe("WalletButton", () => {
  it("gives every picker its own title, so two buttons on a page stay labelled", () => {
    render(
      <>
        <WalletButton variant="secondary" />
        <WalletButton />
      </>,
    );
    const titles = screen.getAllByRole("heading", {
      name: "Connect a wallet",
      hidden: true,
    });
    expect(titles).toHaveLength(2);
    expect(titles[0]?.id).not.toBe(titles[1]?.id);
  });

  it("opens the account menu and closes it on Escape", () => {
    const key = Keypair.generate().publicKey;
    wallet.publicKey = key;
    render(<WalletButton />);
    const toggle = screen.getByRole("button", {
      name: `Wallet ${shortKey(key.toBase58())}`,
    });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("link", { name: "View on explorer ↗" }),
    ).toHaveAttribute("href", `https://explorer.test/${key.toBase58()}`);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("disconnects from the menu", () => {
    wallet.publicKey = Keypair.generate().publicKey;
    render(<WalletButton />);
    fireEvent.click(screen.getByRole("button", { name: /^Wallet / }));
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    expect(wallet.disconnect).toHaveBeenCalledOnce();
  });

  it("says so when the browser has no clipboard API", async () => {
    wallet.publicKey = Keypair.generate().publicKey;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
    render(<WalletButton />);
    fireEvent.click(screen.getByRole("button", { name: /^Wallet / }));
    fireEvent.click(screen.getByRole("button", { name: "Copy address" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Copy blocked by the browser" }),
      ).toBeInTheDocument(),
    );
  });

  it("says so when the browser blocks the clipboard", async () => {
    wallet.publicKey = Keypair.generate().publicKey;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error("denied")) },
    });
    render(<WalletButton />);
    fireEvent.click(screen.getByRole("button", { name: /^Wallet / }));
    fireEvent.click(screen.getByRole("button", { name: "Copy address" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Copy blocked by the browser" }),
      ).toBeInTheDocument(),
    );
  });
});

describe("walletHint", () => {
  it("says what each kind of wallet does when picked", () => {
    expect(walletHint(GUEST_WALLET_NAME)).toMatch(/^No install/);
    expect(walletHint("Mobile Wallet Adapter")).toMatch(
      /wallet app on this phone/,
    );
    expect(walletHint("Phantom")).toMatch(/^Installed in this browser/);
  });
});
