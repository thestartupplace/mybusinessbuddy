"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpDown, ChevronRight, Minus, Pencil, TrendingDown, TrendingUp } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { Sparkline } from "@/components/ui/Sparkline";
import { AttainmentBar, StatusPill } from "@/components/ui/StatusPill";
import { cn, formatValue, relativeTime, STATUS_META } from "@/lib/format";
import type { KpiInsight } from "@/lib/types";

type SortKey = "name" | "teamName" | "attainment" | "actual" | "deltaPct";

const COLUMNS: Array<{ key: SortKey | null; label: string; className?: string }> = [
  { key: "name", label: "KPI" },
  { key: "teamName", label: "Team", className: "hidden md:table-cell" },
  { key: "actual", label: "Actual / Target", className: "hidden sm:table-cell" },
  { key: "attainment", label: "Attainment" },
  { key: "deltaPct", label: "Trend", className: "hidden lg:table-cell" },
  { key: null, label: "Status" },
  { key: null, label: "", className: "w-10" },
];

export function MetricsTable({
  kpis,
  onEdit,
  pendingId,
}: {
  kpis: KpiInsight[];
  onEdit?: (kpi: KpiInsight) => void;
  /** KPI currently being written back to the API — shown as a subtle pulse. */
  pendingId?: string | null;
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "attainment",
    dir: "asc",
  });
  const [expanded, setExpanded] = useState<string | null>(null);

  const rows = useMemo(() => {
    const sorted = [...kpis].sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv));
      return sort.dir === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [kpis, sort]);

  function toggleSort(key: SortKey) {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" },
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="KPI Register"
        subtitle={`${kpis.length} metric${kpis.length === 1 ? "" : "s"} in the current view`}
      />

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-surface-border bg-surface-sunken/60">
              {COLUMNS.map((col, i) => (
                <th
                  key={`${col.label}-${i}`}
                  scope="col"
                  className={cn(
                    "px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-faint",
                    col.className,
                  )}
                >
                  {col.key ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key as SortKey)}
                      className="focus-ring inline-flex items-center gap-1 rounded transition hover:text-ink"
                    >
                      {col.label}
                      <ArrowUpDown
                        className={cn(
                          "h-3 w-3 transition",
                          sort.key === col.key ? "text-brand-500" : "opacity-40",
                        )}
                      />
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length} className="px-4 py-14 text-center">
                  <p className="text-sm font-medium text-ink-muted">
                    No KPIs match these filters
                  </p>
                  <p className="mt-1 text-xs text-ink-faint">
                    Try clearing the search or widening the team filter.
                  </p>
                </td>
              </tr>
            )}

            {rows.map((kpi) => {
              const isOpen = expanded === kpi.id;
              const TrendIcon =
                kpi.trend === "improving"
                  ? TrendingUp
                  : kpi.trend === "declining"
                    ? TrendingDown
                    : Minus;
              return (
                <Fragment key={kpi.id}>
                  <tr
                    onClick={() => setExpanded(isOpen ? null : kpi.id)}
                    className={cn(
                      "cursor-pointer border-b border-surface-border/70 transition-colors",
                      isOpen ? "bg-surface-sunken/70" : "hover:bg-surface-sunken/50",
                      pendingId === kpi.id && "animate-pulse",
                    )}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-2.5">
                        <span
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                          style={{ background: STATUS_META[kpi.status].hex }}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{kpi.name}</p>
                          <p className="truncate text-[11px] text-ink-faint">
                            {kpi.category} · {kpi.timeframe}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="hidden px-4 py-3 md:table-cell">
                      <p className="truncate text-xs text-ink-muted">{kpi.teamName}</p>
                      <p className="truncate text-[11px] text-ink-faint">
                        {kpi.departmentName}
                      </p>
                    </td>

                    <td className="hidden px-4 py-3 sm:table-cell">
                      <span className="num font-semibold text-ink">
                        {formatValue(kpi.actual, kpi.unit)}
                      </span>
                      <span className="num text-xs text-ink-faint">
                        {" / "}
                        {formatValue(kpi.target, kpi.unit)}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <AttainmentBar attainment={kpi.attainment} status={kpi.status} />
                    </td>

                    <td className="hidden px-4 py-3 lg:table-cell">
                      <div className="flex items-center gap-2">
                        <Sparkline
                          values={kpi.history.map((p) => p.actual)}
                          color={STATUS_META[kpi.status].hex}
                          width={64}
                          height={22}
                        />
                        <span
                          className={cn(
                            "num inline-flex items-center gap-0.5 text-xs font-medium",
                            kpi.trend === "improving"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : kpi.trend === "declining"
                                ? "text-red-600 dark:text-red-400"
                                : "text-ink-faint",
                          )}
                        >
                          <TrendIcon className="h-3 w-3" />
                          {Math.abs(kpi.deltaPct).toFixed(1)}%
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <StatusPill status={kpi.status} size="sm" />
                    </td>

                    <td className="px-2 py-3 text-right">
                      <ChevronRight
                        className={cn(
                          "inline h-4 w-4 text-ink-faint transition-transform",
                          isOpen && "rotate-90",
                        )}
                      />
                    </td>
                  </tr>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <tr>
                        <td colSpan={COLUMNS.length} className="p-0">
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.22, ease: "easeOut" }}
                            className="overflow-hidden border-b border-surface-border bg-surface-sunken/40"
                          >
                            <div className="grid gap-4 px-4 py-4 sm:grid-cols-[1fr_auto]">
                              <div className="min-w-0">
                                <p className="text-xs text-ink-muted">
                                  {kpi.description}
                                </p>
                                {kpi.notes && (
                                  <p className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                                    {kpi.notes}
                                  </p>
                                )}
                                <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[11px]">
                                  <Detail label="Owner" value={kpi.ownerName} />
                                  <Detail
                                    label="Previous"
                                    value={formatValue(kpi.previous, kpi.unit)}
                                  />
                                  <Detail
                                    label="Direction"
                                    value={kpi.direction === "up" ? "Higher is better" : "Lower is better"}
                                  />
                                  <Detail label="Weight" value={`${kpi.weight}/5`} />
                                  <Detail
                                    label="Updated"
                                    value={relativeTime(kpi.updatedAt)}
                                  />
                                </dl>
                              </div>

                              {onEdit && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onEdit(kpi);
                                  }}
                                  className="focus-ring inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-lg border border-surface-border bg-surface-raised px-3 text-xs font-medium text-ink-muted transition hover:text-ink"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Update value
                                </button>
                              )}
                            </div>
                          </motion.div>
                        </td>
                      </tr>
                    )}
                  </AnimatePresence>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-ink-faint">{label}</dt>
      <dd className="mt-0.5 font-medium text-ink-muted">{value}</dd>
    </div>
  );
}
