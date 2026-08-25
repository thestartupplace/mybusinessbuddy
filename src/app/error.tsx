"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { useEffect } from "react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[dashboard] render failed:", error);
  }, [error]);

  return (
    <main className="grid min-h-screen place-items-center bg-surface-base p-6">
      <div className="card max-w-md p-6 text-center">
        <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-base font-semibold tracking-tight">
          The dashboard could not be rendered
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          No KPI data was changed. Reloading usually clears this; if it keeps
          happening, the reference in your logs is{" "}
          <code className="rounded bg-surface-sunken px-1 py-0.5 font-mono text-xs">
            {error.digest ?? "n/a"}
          </code>
          .
        </p>
        <button
          type="button"
          onClick={reset}
          className="focus-ring mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition hover:brightness-110"
        >
          <RotateCcw className="h-4 w-4" />
          Try again
        </button>
      </div>
    </main>
  );
}
