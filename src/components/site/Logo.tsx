/** The graticule mark: a globe with its latitude and longitude lines. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="14" cy="14" r="11" />
        <path d="M3 14h22M14 3v22M6 7.5h16M6 20.5h16" />
      </g>
    </svg>
  );
}

export function Wordmark() {
  return <span className="text-[22px] font-extrabold tracking-[-0.02em]">GRATICULE</span>;
}
