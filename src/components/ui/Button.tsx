import type { ButtonHTMLAttributes } from "react";
import { cx } from "./cx";

type Variant = "dark" | "outline" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  dark: "bg-ink text-white hover:bg-ink-2 disabled:bg-[#C9C6BF]",
  outline: "border border-line bg-white text-ink hover:bg-paper",
  ghost: "bg-transparent text-ink hover:bg-paper",
  danger: "bg-crimson text-white hover:bg-pink-ink disabled:bg-[#C9C6BF]",
};
const sizes: Record<Size, string> = {
  sm: "h-10 px-4 text-[15px]",
  md: "h-12 px-6 text-base",
  lg: "h-14 px-8 text-[17px]",
};

export function Button({
  variant = "dark",
  size = "md",
  className,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button
      type={type}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    />
  );
}

export function IconButton({
  label,
  className,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cx(
        "inline-flex size-12 items-center justify-center rounded-full border border-line bg-white text-ink hover:bg-paper",
        className,
      )}
      {...rest}
    />
  );
}
