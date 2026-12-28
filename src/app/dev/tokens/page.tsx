import { notFound } from "next/navigation";

const colors = [
  ["paper", "#F5F4F1"],
  ["paper-2", "#F0EFEC"],
  ["ink", "#1A1A18"],
  ["ink-2", "#33322F"],
  ["muted", "#55544F"],
  ["faint", "#6B6A66"],
  ["line", "#E2DFD8"],
  ["line-2", "#ECE9E3"],
  ["crimson", "#B3122E"],
  ["pink", "#FBE4EA"],
  ["pink-ink", "#8E0E25"],
  ["ok", "#E3F1E8"],
  ["ok-ink", "#14532D"],
] as const;

export const metadata = { title: "Tokens" };

export default function TokensPage() {
  if (process.env.NODE_ENV === "production" && process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-10 p-10">
      <h1 className="text-4xl font-extrabold tracking-tight">Design tokens</h1>
      <section className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-4">
        {colors.map(([name, hex]) => (
          <div key={name} className="overflow-hidden rounded-2xl border border-line-2">
            <div className="h-20" style={{ background: hex }} />
            <div className="p-3 text-sm">
              <b>{name}</b>
              <div className="font-mono text-faint">{hex}</div>
            </div>
          </div>
        ))}
      </section>
      <section className="flex flex-col gap-3">
        <p className="text-[84px] leading-[1.04] font-extrabold tracking-[-0.045em]">
          Find your next
        </p>
        <p className="text-3xl font-semibold tracking-tight">Section heading</p>
        <p className="text-base text-muted">Body text in muted ink on white.</p>
        <p className="font-mono text-sm text-crimson">01 · MONO LABEL</p>
      </section>
    </main>
  );
}
