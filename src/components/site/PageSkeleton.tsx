/** What a page shows while its data loads: grey blocks shaped like the map grid. The header
 * (in the layout) stays on screen above it. */
export function PageSkeleton({ label = "Loading" }: { label?: string }) {
  return (
    <main className="w-full px-6 pt-2 pb-16 md:px-10" aria-busy="true" aria-label={label}>
      <div className="mb-6 h-8 w-64 max-w-full animate-pulse rounded-lg bg-paper-2" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-5">
        {[300, 220, 260, 340, 240, 280, 200, 320].map((h, i) => (
          <div key={i} className="animate-pulse rounded-2xl bg-paper-2" style={{ height: h }} />
        ))}
      </div>
    </main>
  );
}
