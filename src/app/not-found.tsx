import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-surface-base p-6">
      <div className="card max-w-md p-6 text-center">
        <p className="num text-3xl font-semibold tracking-tight text-ink-faint">404</p>
        <h1 className="mt-2 text-base font-semibold tracking-tight">
          That page isn&rsquo;t part of PerformanceTrack
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          The link may be out of date. The dashboard has everything.
        </p>
        <Link
          href="/"
          className="focus-ring mt-5 inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition hover:brightness-110"
        >
          Back to the dashboard
        </Link>
      </div>
    </main>
  );
}
