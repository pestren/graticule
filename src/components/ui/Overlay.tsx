"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "./cx";

/** Modal dialog on the native <dialog> element: focus trap, Esc to close and backdrop come from the browser. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cx(
        "m-auto w-[min(560px,calc(100vw-32px))] rounded-[28px] bg-white p-7 text-ink backdrop:bg-ink/40",
        className,
      )}
    >
      {open && children}
    </dialog>
  );
}

/** Dropdown menu: closes on Esc and outside click, returns focus to the trigger. */
export function Menu({
  open,
  onClose,
  children,
  className,
  label,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    ref.current?.querySelector<HTMLElement>("[role=menuitem]:not([aria-disabled=true])")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      className={cx(
        "absolute z-20 flex flex-col gap-0.5 rounded-3xl bg-white p-2.5 shadow-menu",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function MenuItem({
  children,
  onSelect,
  disabled,
  danger,
}: {
  children: ReactNode;
  onSelect?: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      aria-disabled={disabled || undefined}
      onClick={() => !disabled && onSelect?.()}
      className={cx(
        "flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left text-base font-medium",
        disabled ? "cursor-not-allowed opacity-50" : "hover:bg-paper",
        danger && "text-crimson",
      )}
    >
      {children}
    </button>
  );
}
