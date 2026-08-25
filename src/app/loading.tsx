/** Skeleton that matches the dashboard's real layout, so nothing jumps. */
export default function Loading() {
  return (
    <div className="flex min-h-screen bg-surface-base">
      <div className="hidden h-screen w-[248px] shrink-0 border-r border-surface-border bg-surface-raised lg:block" />
      <div className="flex-1 space-y-5 p-6">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-surface-sunken" />
        <div className="h-14 animate-pulse rounded-2xl bg-surface-sunken" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-[168px] animate-pulse rounded-2xl bg-surface-sunken" />
          ))}
        </div>
        <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
          <div className="h-[360px] animate-pulse rounded-2xl bg-surface-sunken" />
          <div className="h-[280px] animate-pulse rounded-2xl bg-surface-sunken" />
        </div>
        <div className="h-[420px] animate-pulse rounded-2xl bg-surface-sunken" />
      </div>
      <span className="sr-only">Loading the performance dashboard…</span>
    </div>
  );
}
