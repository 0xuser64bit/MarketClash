import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./modal";

const escape = (dialog: HTMLElement) =>
  fireEvent(dialog, new Event("cancel", { cancelable: true }));

describe("Modal", () => {
  it("is a labelled dialog that closes on Escape", () => {
    const onClose = vi.fn();
    render(
      <Modal labelledBy="t" onClose={onClose}>
        <h2 id="t">Join match</h2>
      </Modal>,
    );
    escape(screen.getByRole("dialog", { name: "Join match" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("stays open on Escape while a wallet request is in flight", () => {
    const onClose = vi.fn();
    render(
      <Modal label="Join" onClose={onClose} dismissible={false}>
        <p>Waiting for wallet…</p>
      </Modal>,
    );
    escape(screen.getByRole("dialog", { name: "Join" }));
    expect(onClose).not.toHaveBeenCalled();
  });
});
