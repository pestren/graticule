import Image from "next/image";

/** The Graticule pin (hand-painted, red). Decorative next to the wordmark, so alt is empty. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <Image
      src="/brand/pin-96.png"
      width={size}
      height={size}
      alt=""
      priority
      className="shrink-0"
    />
  );
}

export function Wordmark() {
  return <span className="text-[22px] font-extrabold tracking-[-0.02em]">GRATICULE</span>;
}
