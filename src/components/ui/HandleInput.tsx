"use client";

import { useId } from "react";
import { HANDLE_PREFIX_MAX, HANDLE_SUFFIX } from "@/lib/handles-shared";
import { cx } from "./cx";

/** Username field: people type the name part, "@" and "mapfolk" are fixed around it. */
export function HandleInput({
  label = "Username",
  value,
  onChange,
  hint,
  error,
  disabled,
}: {
  label?: string;
  value: string;
  onChange: (prefix: string) => void;
  hint?: string;
  error?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <span className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold text-ink">
          {label}
        </label>
        <span className="text-xs text-faint tabular-nums">
          {value.length} / {HANDLE_PREFIX_MAX}
        </span>
      </span>
      <span
        className={cx(
          "flex h-13 w-full items-center rounded-2xl border border-line bg-white px-4 text-base focus-within:border-ink focus-within:ring-2 focus-within:ring-ink/15",
          error && "border-crimson",
          disabled && "opacity-60",
        )}
      >
        <span className="text-faint" aria-hidden="true">
          @
        </span>
        {/* the hidden copy sizes the box to the exact text, so "mapfolk" sits right after it */}
        <span className="inline-grid h-full min-w-0 items-center">
          <span
            aria-hidden="true"
            className="invisible col-start-1 row-start-1 pr-px whitespace-pre"
          >
            {value || "orbit"}
          </span>
          <input
            id={id}
            value={value}
            disabled={disabled}
            maxLength={HANDLE_PREFIX_MAX}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="orbit"
            size={1}
            aria-invalid={error ? true : undefined}
            aria-describedby={`${id}-sfx${error ? ` ${id}-err` : ""}${hint ? ` ${id}-hint` : ""}`}
            onChange={(e) =>
              // "mapfolk" is added for you, so a pasted or typed "…mapfolk" isn't doubled
              onChange(
                e.target.value
                  .toLowerCase()
                  .replace(/\s/g, "")
                  .replace(new RegExp(`${HANDLE_SUFFIX}$`), ""),
              )
            }
            className="col-start-1 row-start-1 h-full w-full min-w-0 bg-transparent text-ink outline-none placeholder:text-faint focus-visible:outline-none"
          />
        </span>
        <span id={`${id}-sfx`} className="font-semibold text-ink">
          {HANDLE_SUFFIX}
        </span>
      </span>
      {error ? (
        <span id={`${id}-err`} role="alert" className="text-sm text-crimson">
          {error}
        </span>
      ) : hint ? (
        <span id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </span>
      ) : null}
    </span>
  );
}
