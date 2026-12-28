"use client";

import {
  useId,
  useState,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
  type SelectHTMLAttributes,
} from "react";
import { cx } from "./cx";

const box =
  "w-full rounded-2xl border border-line bg-white px-4 text-base text-ink placeholder:text-faint focus-visible:border-ink";

type Common = { label: string; hint?: string; error?: string; hideLabel?: boolean };

function Label({
  id,
  label,
  hint,
  hideLabel,
  counter,
}: {
  id: string;
  label: string;
  hint?: string;
  hideLabel?: boolean;
  counter?: string;
}) {
  return (
    <span
      className={cx(
        "flex items-baseline justify-between gap-2 text-sm font-semibold",
        hideLabel && "sr-only",
      )}
    >
      <label htmlFor={id}>{label}</label>
      {(hint || counter) && <span className="font-normal text-faint">{counter ?? hint}</span>}
    </span>
  );
}

function ErrorText({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <span id={id} role="alert" className="text-sm text-crimson">
      {error}
    </span>
  );
}

export function Input({
  label,
  hint,
  error,
  hideLabel,
  className,
  maxLength,
  onChange,
  ...rest
}: Common & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const [len, setLen] = useState(String(rest.value ?? rest.defaultValue ?? "").length);
  return (
    <span className="flex flex-col gap-1.5">
      <Label
        id={id}
        label={label}
        hint={hint}
        hideLabel={hideLabel}
        counter={maxLength ? `${len} / ${maxLength}` : undefined}
      />
      <input
        id={id}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        className={cx(box, "h-13", error && "border-crimson", className)}
        onChange={(e) => {
          setLen(e.target.value.length);
          onChange?.(e);
        }}
        {...rest}
      />
      <ErrorText id={`${id}-err`} error={error} />
    </span>
  );
}

export function Textarea({
  label,
  hint,
  error,
  hideLabel,
  className,
  maxLength,
  onChange,
  ...rest
}: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  const [len, setLen] = useState(String(rest.value ?? rest.defaultValue ?? "").length);
  return (
    <span className="flex flex-col gap-1.5">
      <Label
        id={id}
        label={label}
        hint={hint}
        hideLabel={hideLabel}
        counter={maxLength ? `${len} / ${maxLength}` : undefined}
      />
      <textarea
        id={id}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        className={cx(box, "min-h-24 resize-none py-3", error && "border-crimson", className)}
        onChange={(e) => {
          setLen(e.target.value.length);
          onChange?.(e);
        }}
        {...rest}
      />
      <ErrorText id={`${id}-err`} error={error} />
    </span>
  );
}

export function Select({
  label,
  hint,
  error,
  hideLabel,
  className,
  children,
  ...rest
}: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <span className="flex flex-col gap-1.5">
      <Label id={id} label={label} hint={hint} hideLabel={hideLabel} />
      <select id={id} className={cx(box, "h-13", className)} {...rest}>
        {children}
      </select>
      <ErrorText id={`${id}-err`} error={error} />
    </span>
  );
}

export function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 text-left"
    >
      <span className="flex flex-col gap-0.5">
        <b className="text-[17px]">{label}</b>
        {description && <span className="text-sm text-muted">{description}</span>}
      </span>
      <span
        className={cx(
          "relative h-8 w-[54px] shrink-0 rounded-full transition-colors",
          checked ? "bg-ink" : "bg-line",
        )}
      >
        <span
          className={cx(
            "absolute top-[3px] size-[26px] rounded-full bg-white shadow transition-[left]",
            checked ? "left-[25px]" : "left-[3px]",
          )}
        />
      </span>
    </button>
  );
}
