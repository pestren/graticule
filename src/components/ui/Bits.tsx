import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

export function Chip({
  selected,
  className,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean }) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cx(
        "inline-flex h-11 items-center rounded-full px-5 text-[15px] font-semibold whitespace-nowrap transition-colors",
        selected ? "bg-ink text-white" : "border border-line-2 bg-white text-ink hover:bg-paper",
        className,
      )}
      {...rest}
    />
  );
}

export function Avatar({
  name,
  src,
  size = 46,
  color = "#B3122E",
}: {
  name: string;
  src?: string;
  size?: number;
  color?: string;
}) {
  const style = { width: size, height: size };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" style={style} className="shrink-0 rounded-full object-cover" />;
  }
  return (
    <span
      aria-hidden="true"
      style={{ ...style, background: color, fontSize: size * 0.38 }}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Shows `tip` on hover and on keyboard focus of anything inside. */
export function Tooltip({
  tip,
  children,
  side = "left",
}: {
  tip: ReactNode;
  children: ReactNode;
  side?: "left" | "top";
}) {
  return (
    <span className="group/tip relative block">
      {children}
      <span
        role="tooltip"
        className={cx(
          "pointer-events-none absolute z-30 hidden w-60 rounded-xl bg-ink px-3.5 py-2.5 text-[13px] leading-snug text-white group-focus-within/tip:block group-hover/tip:block",
          side === "left" ? "top-2 right-[calc(100%+10px)]" : "bottom-[calc(100%+8px)] left-0",
        )}
      >
        {tip}
      </span>
    </span>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "error" | "ok";
  children: ReactNode;
}) {
  const tones = {
    info: "bg-paper text-ink-2",
    error: "bg-pink text-pink-ink",
    ok: "bg-ok text-ok-ink",
  };
  return (
    <div className={cx("rounded-2xl px-4 py-3 text-sm leading-relaxed", tones[tone])}>
      {children}
    </div>
  );
}
