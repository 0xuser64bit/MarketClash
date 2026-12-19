"use client";

import { type ReactNode, useEffect, useRef } from "react";

/**
 * A modal on the native `<dialog>`: `showModal()` gives focus containment, an inert page
 * behind it and Escape to close. While `dismissible` is false (a wallet request is in
 * flight), Escape does nothing.
 */
export function Modal({
  labelledBy,
  label,
  onClose,
  dismissible = true,
  className = "max-w-2xl",
  children,
}: {
  labelledBy?: string;
  label?: string;
  onClose: () => void;
  dismissible?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // jsdom has no showModal; the open attribute still renders the content there.
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else dialog.setAttribute("open", "");
    return () => {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-sm border border-line-strong bg-raised p-6 text-ink shadow-lift sm:p-8 ${className}`}
    >
      {children}
    </dialog>
  );
}
