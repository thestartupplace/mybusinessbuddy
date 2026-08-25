"use client";

import { AlertCircle, CheckCircle2, Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { useDashboard } from "@/components/providers/DashboardProvider";
import type { ImportResult } from "@/components/providers/DashboardProvider";
import { cn } from "@/lib/format";
import { selectAllInsights, toCsv } from "@/lib/selectors";
import type { KpiInsight } from "@/lib/types";

export function ReportsView() {
  const { snapshot, visible, filters, importCsv } = useDashboard();
  const [lastResult, setLastResult] = useState<ImportResult | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function download(rows: KpiInsight[], name: string) {
    const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFile(file: File) {
    setImporting(true);
    const result = await importCsv(file);
    setLastResult(result);
    setImporting(false);
  }

  const stamp = new Date().toISOString().slice(0, 10);

  return (
    <>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Reports</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Export the KPI register as a CSV report, or upload one to bulk-update
          values.
        </p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Export a report"
            subtitle="Downloads a CSV of the KPI register"
          />
          <div className="flex flex-wrap gap-2 p-5">
            <button
              type="button"
              onClick={() =>
                download(visible, `performancetrack-${filters.timeframe}-current-view-${stamp}.csv`)
              }
              className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg border border-surface-border bg-surface-raised px-3 text-sm font-medium text-ink-muted transition hover:text-ink"
            >
              <Download className="h-4 w-4" />
              Current view ({visible.length})
            </button>
            <button
              type="button"
              onClick={() =>
                download(
                  selectAllInsights(snapshot, filters.timeframe),
                  `performancetrack-${filters.timeframe}-all-${stamp}.csv`,
                )
              }
              className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg border border-surface-border bg-surface-raised px-3 text-sm font-medium text-ink-muted transition hover:text-ink"
            >
              <Download className="h-4 w-4" />
              Everything ({snapshot.kpis.length})
            </button>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Upload a report"
            subtitle='Rows are matched by "KPI" name — Actual, Target and Notes columns are applied'
          />
          <div
            className="p-5"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="focus-ring flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-surface-border px-4 py-8 text-center transition hover:border-brand-500/50 hover:bg-surface-sunken disabled:opacity-60"
            >
              <Upload className="h-5 w-5 text-ink-faint" />
              <span className="text-sm font-medium text-ink">
                {importing ? "Uploading…" : "Click to choose a CSV file"}
              </span>
              <span className="text-xs text-ink-faint">or drop it here</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              aria-label="Choose a CSV report to upload"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
                e.target.value = "";
              }}
            />

            {lastResult && (
              <div className="mt-4 space-y-2 rounded-lg border border-surface-border bg-surface-sunken/60 p-3 text-xs">
                <p className="flex items-center gap-1.5 font-medium text-ink">
                  {lastResult.updatedCount > 0 ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 text-red-500" />
                  )}
                  {lastResult.updatedCount} KPI
                  {lastResult.updatedCount === 1 ? "" : "s"} updated
                </p>
                {lastResult.errors.length > 0 && (
                  <ul
                    className={cn(
                      "space-y-1 text-ink-faint",
                      lastResult.errors.length > 4 && "max-h-32 overflow-y-auto",
                    )}
                  >
                    {lastResult.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
